// Respaldo lógico local. Usa el cliente de la misma imagen de PostgreSQL que el servidor.
import { execFileSync, spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream, readFileSync, readdirSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { createGunzip, createGzip } from 'node:zlib';

const formato = 'ponitero-pg-v1';
const directorioCopias = join(homedir(), 'Respaldos-ponitero');
const directorioClaves = join(homedir(), '.ponitero', 'claves');
const conexion = ['-U', 'supabase_admin', '-d', 'postgres'];
const huella = texto => createHash('sha256').update(texto).digest('hex');

function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

function docker(args, input) {
  return execFileSync('docker', args, { input, encoding: 'utf8', stdio: ['pipe','pipe','pipe'] }).trim();
}

function contenedorLocal() {
  const host = process.env.DOCKER_CONTEXT ? null : process.env.DOCKER_HOST;
  const endpoint = host || docker(['context','inspect','--format','{{.Endpoints.docker.Host}}']);
  exigir(/^(unix|npipe):\/\//.test(endpoint), 'Usa un contexto local de Docker, sin SSH ni TCP.');
  const id = readFileSync('supabase/config.toml', 'utf8').match(/^project_id\s*=\s*"(ponitero(?:-[a-z0-9-]+)?)"/m)?.[1];
  exigir(id, 'Se requiere el proyecto local de ponitero.');
  const nombre = 'supabase_db_' + id;
  const etiqueta = docker(['inspect','--format','{{index .Config.Labels "com.supabase.cli.project"}}',nombre]);
  exigir(etiqueta === id, 'La etiqueta del contenedor y el proyecto de Supabase no coinciden.');
  console.log('Base local seleccionada:', nombre);
  return nombre;
}

function consulta(db, sql) {
  const salida = docker(['exec','-i',db,'psql',...conexion,'-XAtq','-v','ON_ERROR_STOP=1'], sql);
  return JSON.parse(salida);
}

// Ordenar las huellas conserva duplicados y evita depender del orden físico de las filas.
const sesion = "set timezone = 'UTC'; set datestyle = 'ISO, MDY'; set bytea_output = 'hex';";
const huellaTabla = `encode(sha256(convert_to(coalesce(string_agg(h, '' order by h collate "C"), ''), 'UTF8')), 'hex')`;
const filasParaHuella = tabla => `(select encode(sha256(convert_to(to_jsonb(f)::text, 'UTF8')), 'hex') h from ${tabla} f) filas`;

function inventario(db) {
  const datos = consulta(db, readFileSync(new URL('./inventario-respaldo.sql', import.meta.url),'utf8'));
  const { otrosServicios, columnas, tablas, secuencias, disparadores, migraciones, postgres, auth } = datos;
  exigir(!otrosServicios, 'Hay Storage, MFA o identidades fuera del flujo de correo. Se requiere un plan de traslado específico.');
  const archivos = readdirSync('supabase/migrations').filter(n => n.endsWith('.sql')).sort();
  const versiones = archivos.map(n => n.split('_')[0]);
  exigir(postgres === 17 && tablas.includes('campo.trips') && JSON.stringify(versiones) === JSON.stringify(migraciones),
    'Se requiere PostgreSQL 17 con todas las migraciones de este código. Revisa npm run db:migrate.');
  const definicion = archivos.map(n => [n, huella(readFileSync(join('supabase/migrations', n), 'utf8').replace(/\r\n/g, '\n'))]);
  for (const nombre of [...tablas, ...secuencias, ...disparadores.map(([tabla]) => tabla)]) {
    exigir(/^(campo|auth)\.[a-z_][a-z0-9_]*$/.test(nombre), 'Nombre SQL fuera del catálogo esperado.');
  }
  exigir(disparadores.every(([,nombre]) => /^[a-z_][a-z0-9_]*$/.test(nombre)), 'Disparador incompatible.');
  const esquema = huella(JSON.stringify({ postgres, auth, definicion, columnas, disparadores, secuencias }));
  const filas = tablas.map(t => `select '${t}' tabla, count(*)::text cantidad, ${huellaTabla} huella from ${filasParaHuella(t)}`);
  const siguientes = secuencias.map(s => `'${s}',(select (last_value + is_called::int)::text from ${s})`);
  const totales = consulta(db, `${sesion}
    select json_build_object('filas', json_object_agg(tabla, cantidad order by tabla),
      'huellas', json_object_agg(tabla, huella order by tabla),
      'siguientes', json_build_object(${siguientes}))
    from (${filas.join(' union all ')}) inventario;`);
  return { esquema, ultima: migraciones.at(-1), tablas, disparadores, ...totales };
}

// No mostrar stderr de COPY, que puede incluir campos de la fila que produjo el error.
function ejecutar(db, comando, entrada) {
  const hijo = spawn('docker', ['exec', ...(entrada ? ['-i'] : []), db, ...comando],
    { stdio: [entrada ? 'pipe' : 'ignore', entrada ? 'ignore' : 'pipe', 'pipe'] });
  let estado = '';
  hijo.stderr.setEncoding('utf8').on('data', texto => {
    const codigo = texto.match(/ERROR:\s+([A-Z0-9]{5})\b/)?.[1];
    if (codigo) estado = ' (SQLSTATE ' + codigo + ')';
  });
  const fin = new Promise((ok, fallo) => {
    hijo.on('error', fallo);
    hijo.on('close', codigo => codigo === 0 ? ok() :
      fallo(new Error(`Falló ${comando[0]}${estado}. Revisa Docker, el esquema y el espacio disponible.`)));
  });
  return { hijo, fin };
}

function revision() {
  try {
    return execFileSync('git', ['rev-parse','HEAD'], { encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim();
  } catch {
    return 'sin referencia de Git';
  }
}

async function respaldar(db, origen, carpeta) {
  const clave = randomBytes(32);
  const iv = randomBytes(12);
  const fecha = new Date().toISOString();
  const nombre = 'ponitero-' + fecha.replace(/[:.]/g, '-') + '-' + randomBytes(4).toString('hex');
  const archivo = resolve(carpeta, nombre + '.sql.gz.enc');
  const llave = join(directorioClaves, nombre + '.clave.json');
  const parcial = archivo + '.parcial';
  await mkdir(carpeta, { recursive: true, mode: 0o700 });
  await mkdir(directorioClaves, { recursive: true, mode: 0o700 });
  const { esquema, ultima, filas, huellas, siguientes } = origen;
  const ficha = { formato, fecha, revision: revision(), esquema, ultima, filas, huellas, siguientes };
  const cifrar = createCipheriv('aes-256-gcm', clave, iv);
  cifrar.setAAD(Buffer.from(JSON.stringify(ficha)));
  // El reinicio de las secuencias se hace con ALTER SEQUENCE transaccional al restaurar.
  const { hijo, fin } = ejecutar(db, ['pg_dump', ...conexion, '--data-only', '--no-owner',
    '--no-privileges', '--no-comments', '--lock-wait-timeout=5s', '--strict-names',
    ...origen.tablas.flatMap(t => ['--table', t]),
    ...Object.keys(siguientes).map(s => '--exclude-table-data=' + s)], false);
  try {
    const flujo = pipeline(hijo.stdout, createGzip(), cifrar, createWriteStream(parcial, { flags:'wx', mode:0o600 }));
    await Promise.all([flujo, fin]);
    exigir(JSON.stringify(inventario(db)) === JSON.stringify(origen),
      'Cambió el inventario durante la copia. Pausa las escrituras y vuelve a respaldar.');
    const secreto = { ficha, clave: clave.toString('hex'), iv: iv.toString('hex'), etiqueta: cifrar.getAuthTag().toString('hex') };
    await writeFile(llave, JSON.stringify(secreto) + '\n', { flag:'wx', mode:0o600 });
    await rename(parcial, archivo);
    console.log('Respaldo cifrado:', archivo);
    console.log('Llave privada:', llave);
    console.log('Guarda la llave por separado. Se requiere para restaurar. Tablas:', origen.tablas.length);
  } finally {
    await rm(parcial, { force: true });
  }
}

function carga(db, destino, ficha, sql) {
  const disparadores = accion => destino.disparadores.map(([tabla, nombre]) =>
    `alter table ${tabla} ${accion} trigger ${nombre};`).join('\n');
  const verificar = cargada => `do $control$ begin
    ${destino.tablas.map(t => cargada
      ? `if (select count(*) <> ${ficha.filas[t]} or ${huellaTabla} <> '${ficha.huellas[t]}' from ${filasParaHuella(t)})
          then raise exception 'Contenido incorrecto en ${t}'; end if;`
      : `if exists (select from ${t}) then raise exception 'Destino ocupado'; end if;`).join('\n')}
    end $control$;`;
  // Solo se suspenden disparadores de aplicación. Las llaves foráneas continúan activas.
  async function* transaccion() {
    yield `begin;
      set local lock_timeout = '5s';
      lock table ${destino.tablas.join(',')} in share row exclusive mode nowait;
      ${verificar(false)}
      ${disparadores('disable')}
    `;
    yield* sql;
    // Invalidar los enlaces anteriores. Las sesiones y los tokens de actualización se excluyen del dump.
    yield `
      ${sesion}
      ${verificar(true)}
      update auth.users set recovery_token='', confirmation_token='', reauthentication_token='',
        email_change_token_current='', email_change_token_new='', phone_change_token='',
        recovery_sent_at=null, confirmation_sent_at=null, reauthentication_sent_at=null,
        email_change_sent_at=null, phone_change_sent_at=null;
      ${disparadores('enable')}
      ${Object.keys(destino.siguientes).map(s => `alter sequence ${s} restart with ${ficha.siguientes[s]};`).join('\n')}
      commit;
    `;
  }
  const { hijo, fin } = ejecutar(db, ['psql', ...conexion, '-Xq', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], true);
  return Promise.all([pipeline(transaccion(), hijo.stdin), fin]);
}

async function restaurar(db, destino, ruta, llave, aplicar) {
  const nombre = basename(ruta).replace(/\.sql\.gz\.enc$/, '');
  const secreto = JSON.parse(readFileSync(llave || join(directorioClaves,nombre + '.clave.json'), 'utf8'));
  const { ficha, clave, iv, etiqueta } = secreto;
  exigir(ficha?.formato === formato && /^[0-9a-f]{64}$/.test(clave) && /^[0-9a-f]{24}$/.test(iv)
    && /^[0-9a-f]{32}$/.test(etiqueta), 'La llave no corresponde al formato de ponitero.');
  const temporal = await mkdtemp(join(tmpdir(), 'ponitero-restaurar-'));
  const copia = join(temporal, 'respaldo.enc');
  function descifrar() {
    const flujo = createDecipheriv('aes-256-gcm', Buffer.from(clave,'hex'), Buffer.from(iv,'hex'));
    flujo.setAAD(Buffer.from(JSON.stringify(ficha)));
    flujo.setAuthTag(Buffer.from(etiqueta, 'hex'));
    return flujo;
  }
  try {
    // Autenticar la copia privada completa antes de entregar SQL a PostgreSQL.
    await copyFile(ruta, copia);
    try {
      await pipeline(createReadStream(copia), descifrar(), createGunzip(), async datos => {
        for await (const bloque of datos) { /* Verificar sin guardar datos descifrados. */ }
      });
    } catch {
      throw new Error('Respaldo incompleto, alterado o con otra llave. No se ejecutó SQL de restauración.');
    }
    console.log('Integridad verificada. Fecha UTC:', ficha.fecha, 'Revisión:', ficha.revision, 'Migración:', ficha.ultima);
    exigir(ficha.esquema === destino.esquema, 'El esquema difiere. Utiliza la revisión del respaldo con sus migraciones y versión de Supabase.');
    for (const t of destino.tablas) {
      exigir(/^\d+$/.test(ficha.filas[t]) && /^[0-9a-f]{64}$/.test(ficha.huellas?.[t]), 'Faltan conteos o huellas de contenido.');
    }
    for (const s of Object.keys(destino.siguientes)) exigir(/^\d+$/.test(ficha.siguientes[s]), 'Faltan secuencias.');
    const ocupado = destino.tablas.some(t => destino.filas[t] !== '0');
    if (!aplicar) {
      console.log(ocupado ? 'Destino ocupado. La restauración quedaría bloqueada.' : 'Destino vacío y compatible.');
      console.log('Verificación de solo lectura. Para restaurar en una base vacía agrega --aplicar.');
      return;
    }
    exigir(!ocupado, 'Restauración bloqueada. Hay cuentas o datos en el destino. Usa una instalación vacía sin demo.');
    const sql = createGunzip();
    await Promise.all([pipeline(createReadStream(copia), descifrar(), sql), carga(db, destino, ficha, sql)]);
    console.log('Restauración confirmada. Conteos y contenido comprobados en', destino.tablas.length, 'tablas. Inicia sesión de nuevo.');
  } finally {
    await rm(temporal, { recursive: true, force: true });
  }
}

async function main() {
  const { positionals: [accion, archivo, ...extras], values } = parseArgs({
    allowPositionals: true, options: {
      destino: { type:'string' }, clave: { type:'string' }, aplicar: { type:'boolean' }, ayuda: { type:'boolean' },
    },
  });
  if (values.ayuda) {
    console.log('npm run db:backup -- [--destino carpeta]\nnpm run db:restore -- archivo.sql.gz.enc [--clave archivo.clave.json] [--aplicar]');
    return;
  }
  const respaldo = accion === 'respaldar' && !archivo && !values.clave && !values.aplicar;
  const restauracion = accion === 'restaurar' && archivo && !values.destino;
  exigir(!extras.length && (respaldo || restauracion), 'Argumentos incorrectos. Consulta --ayuda.');
  const db = contenedorLocal();
  const estado = inventario(db);
  if (respaldo) return respaldar(db, estado, values.destino || directorioCopias);
  await restaurar(db, estado, archivo, values.clave, values.aplicar);
}

main().catch(error => {
  console.error('Error:', error.stderr
    ? 'No se pudo consultar Docker o PostgreSQL. Comprueba Docker local, npm run db:start y npm run db:migrate.'
    : error instanceof SyntaxError ? 'Revisa el formato de la llave o del inventario.' : error.message);
  process.exitCode = 1;
});
