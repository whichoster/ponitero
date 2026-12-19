# ponitero · Infraestructura, despliegue y recuperación

Esta guía permite arrancar la aplicación desde un clon limpio, trasladar una instalación local completa y decidir cuándo apagar el equipo de origen. Los comandos se ejecutan desde la raíz del repositorio, en una terminal compatible con Bash o Zsh. La prueba se hizo en macOS con Docker Desktop.

**Elige una ruta antes de crear cuentas.** Una copia recupera todos los negocios de la instalación, incluidos los eliminados y su historial. El responsable de la copia debe estar autorizado para administrar la instalación completa.

| Objetivo | Orden de trabajo |
|---|---|
| Probar el sistema por primera vez | [Preparar el equipo](#preparar-el-equipo) → [crear la demostración](#instalación-de-demostración) → [arrancar y comprobar](#arranque-y-aceptación) |
| Retomar con los datos del equipo anterior | [Respaldar en origen](#respaldo-en-el-equipo-de-origen) → [preparar el equipo](#preparar-el-equipo) → [restaurar sin demo](#restauración-en-el-equipo-nuevo) → [aceptar el traslado](#arranque-y-aceptación) |
| Actualizar una instalación en uso | [Respaldar](#respaldo-en-el-equipo-de-origen) → [actualizar y verificar](#actualización-y-regreso-a-la-versión-anterior) |
| Ensayar sin interrumpir la base original | [Montar un segundo proyecto local](#ensayo-en-el-mismo-equipo) |

## Arquitectura y componentes

```text
Navegador → Next.js (3000)
          → API REST de NestJS (3001) → PostgreSQL 17 (54322) → esquema campo
                                     → Supabase Auth vía API local (54321)
                                            → correo de prueba en Mailpit (54324)
Administración técnica → Supabase Studio (54323)
Operador del respaldo → Docker local → pg_dump / psql del contenedor de PostgreSQL
```

| Componente | Cómo se obtiene o genera | Comprobación |
|---|---|---|
| [Git](https://git-scm.com/downloads/) | Acceso de lectura al repositorio. Para publicar cambios se requiere permiso de escritura. | `git --version` y `git rev-parse HEAD` |
| [Node.js y npm](https://nodejs.org/en/download) | Node.js 22 o posterior. Referencia validada de la rama 22 con Node.js 22.23.5 y npm 10.9.9. | `node -v` y `npm -v` |
| [Docker](https://docs.docker.com/get-started/get-docker/) | Docker Desktop en Mac o un motor local compatible con el comando `docker`. El usuario debe tener acceso al motor. | `docker version` muestra cliente y servidor. `docker context show` identifica el contexto. |
| Dependencias del proyecto | `npm ci` instala los espacios de trabajo `api` y `web` desde [package-lock.json](../package-lock.json), incluida la [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) 2.110.0. | `npm exec -- supabase --version` |
| PostgreSQL y servicios de Supabase | `npm run db:start` crea o inicia los contenedores y volúmenes de [supabase/config.toml](../supabase/config.toml). PostgreSQL 17.6 en el ensayo. | `docker ps` y `npm exec -- supabase migration list --local` |
| Esquema y permisos | Las [migraciones](../supabase/migrations) crean tablas, restricciones, funciones, vistas y disparadores. La carga inicial automática está deshabilitada en `[db.seed]`. | La versión del respaldo debe coincidir con las migraciones del proyecto y de la base. |
| Autenticación | Supabase Auth conserva usuarios e identidades. La [plantilla de recuperación](../supabase/templates/recovery.html) enlaza a `/restablecer-contrasena`. | Inicio de sesión y recuperación con una cuenta de ensayo. |
| Backend | NestJS 11 y TypeScript. `npm run build -w api` genera `api/dist/main.js`. | [Salud](http://localhost:3001/health) y [OpenAPI](http://localhost:3001/docs) |
| Interfaz | Next.js 16 y React 19. `npm run build -w web` genera `web/.next`. | [Aplicación local](http://localhost:3000) |

Se necesita conexión a los registros de Git, npm e imágenes durante la primera instalación. Reserva espacio para imágenes, dependencias, volúmenes, una copia temporal cifrada y el crecimiento del registro de transacciones de PostgreSQL. En el ensayo, las imágenes locales de Docker ocupaban aproximadamente 8.4 GB. El tamaño de la base y el de la copia comprimida son distintos. Comprueba `df -h .` y `docker system df` antes de iniciar.

**Red local.** Usa una máquina de confianza. Reserva los puertos de la tabla y comprueba los publicados con `docker ps`. Protege los puertos de desarrollo con el cortafuegos del equipo. Usa `http://localhost:3000` de forma consistente para que coincidan el origen de la web y el enlace de recuperación. Si existe la instalación antigua `campo-costos`, sus volúmenes son independientes. Este procedimiento opera sobre el proyecto `ponitero`.

## Respaldo en el equipo de origen

1. Identifica el proyecto activo con `docker ps`. La referencia normal es `supabase_db_ponitero`. Comprueba la revisión con `git rev-parse HEAD` y conserva los cambios locales de código o migraciones en Git antes del traslado.
2. Termina las capturas y suspende las escrituras de todos los usuarios, incluidas altas y cambios de contraseña. Detén la web y la API con `Ctrl+C`. Deja Docker y Supabase activos. El respaldo lee directamente el contenedor local identificado en `supabase/config.toml`. No usa `DATABASE_URL` del archivo `.env`.
3. Ejecuta el respaldo desde la revisión que corresponde a la base en uso. Si faltan dependencias, ejecuta `npm ci` primero.

```bash
npm run db:backup
```

Para escribir la copia en una unidad privada, usa `npm run db:backup -- --destino "/ruta/privada"`. Cada ejecución genera un nombre único y muestra dos rutas. Conserva ambas.

| Archivo | Destino predeterminado | Custodia |
|---|---|---|
| `ponitero-…sql.gz.enc` | `~/Respaldos-ponitero/` | Copia comprimida y cifrada. Transfiérela por un medio privado y mantén otra copia fuera del equipo. |
| `ponitero-…clave.json` | `~/.ponitero/claves/` | Contiene la llave, datos de autenticación, fecha UTC, revisión de Git, huella de esquema, conteos, huellas de contenido y próximos valores de secuencias. Guárdala en una bóveda o medio separado. |

**Si se pierde la llave, esta copia no se puede restaurar.** Cada archivo necesita su propia llave. Conservar las dos rutas en el mismo disco solo sirve como paso inicial. Transfiere la llave por un canal independiente y restringe la lectura a la persona que hará la recuperación. Evita subir cualquiera de los dos archivos a Git, tickets de soporte o chats. Nunca compartas la salida completa de `supabase status` ni el contenido de `api/.env`.

4. Antes de dejar el origen, valida el archivo con `npm run db:restore -- "/ruta/al/archivo.sql.gz.enc"`. El comando encuentra la llave por el nombre original en su carpeta predeterminada. Sin `--aplicar` se limita a verificar. En el origen es normal ver **Destino ocupado**.
5. Registra la fecha, la revisión de Git, el responsable y el resultado del ensayo de restauración. Si reanudas la operación en el equipo anterior, genera un nuevo respaldo antes del cambio definitivo. Las modificaciones posteriores a la copia quedan en la instalación anterior.

### Alcance del respaldo

| Se conserva | Se prepara por separado |
|---|---|
| Los datos de todas las tablas de `campo`, usuarios e identidades de correo de `auth.users` y `auth.identities`, identificadores, contraseñas almacenadas como hash, roles, permisos, bitácora, borradores, saldos y consecutivos. | La estructura se reconstruye desde las migraciones y los servicios de la versión compatible de Supabase. Repositorio, configuración y respaldos cumplen funciones distintas. |
| PDF guardados, XML y evidencias almacenadas como `bytea` en PostgreSQL. | Archivos que permanezcan en Descargas, fotos sin adjuntar, correos de Mailpit, registros internos de los servicios, sesiones del navegador, claves de servicios y variables de entorno. |

El alcance actual es correo y contraseña. El script se detiene si detecta buckets u objetos de Storage, factores MFA, credenciales WebAuthn o identidades ajenas a ese flujo. Si se incorporan, hay que ampliar y ensayar la recuperación de esos servicios. El esquema de la aplicación y sus cuentas son el alcance de esta copia lógica. El historial administrativo de ponitero está en `campo.audit`. Los datos temporales de sesión y los registros técnicos de Auth quedan fuera.

[El script](../scripts/respaldo-local.mjs) ejecuta [pg_dump de PostgreSQL 17](https://www.postgresql.org/docs/17/app-pgdump.html) con datos de las tablas seleccionadas, comprime el flujo con gzip y lo cifra con AES-256-GCM. El [inventario](../scripts/inventario-respaldo.sql) permite comprobar la compatibilidad. Se cotejan conteos, huellas del contenido y secuencias antes y después de la copia. Si cambian durante la lectura, se cancela el respaldo. La comprobación recorre los datos completos, incluidos los adjuntos. En bases grandes, reserva una ventana de mantenimiento.

## Preparar el equipo

1. Instala Git, Node.js con npm y Docker. Abre Docker y verifica las versiones de la tabla. Las herramientas `pg_dump` y `psql` se ejecutan dentro del contenedor. No hace falta instalarlas en el equipo.
2. Clona el proyecto y entra en la raíz. Si utilizas una copia histórica, selecciona su revisión **antes de iniciar Supabase**.

```bash
git clone --branch main https://github.com/whichoster/ponitero.git
cd ponitero
git status --short --branch
```

Si usas nvm, ejecuta `nvm install` en el primer arranque y `nvm use` al abrir otra terminal en el proyecto. El archivo [.nvmrc](../.nvmrc) selecciona Node.js 22. Comprueba la versión antes de instalar dependencias.

Para trasladar datos, guarda el archivo y su llave en ubicaciones privadas. Ajusta las dos rutas de este ejemplo y mantén la misma terminal durante la restauración. Puedes usar otros nombres si indicas `--clave`. Lee solo la referencia de Git de una llave de procedencia verificada.

```bash
COPIA="$HOME/Traslado/ponitero.sql.gz.enc"
LLAVE="$HOME/.ponitero/claves/traslado.clave.json"
chmod 600 "$COPIA" "$LLAVE"
REVISION=$(node -e 'const {ficha}=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")); if(!/^[a-f0-9]{40}$/.test(ficha.revision)) process.exit(1); console.log(ficha.revision)' "$LLAVE")
git switch --detach "$REVISION"
```

Si la revisión no está disponible o la copia se creó sin Git, identifica el conjunto de migraciones de origen antes de seguir. Para una demostración nueva utiliza `main` y omite el bloque anterior.

3. Instala las dependencias y genera los servicios. En una instalación vacía `db:start` aplica las migraciones. `db:migrate` revisa y aplica las pendientes del proyecto local. `db:configure` obtiene los parámetros del entorno local y crea `api/.env` una sola vez.

```bash
npm ci
npm run db:start
npm run db:migrate
npm run db:configure
npm exec -- supabase migration list --local
```

### Configuración por componente

| Variable | Consumidor | Valor o procedencia |
|---|---|---|
| `DATABASE_URL` | NestJS y pruebas locales | Conexión directa al PostgreSQL de esta instalación. Mantener privada. |
| `SUPABASE_URL` | NestJS y demostración | API de Supabase local, normalmente `http://127.0.0.1:54321`. |
| `SUPABASE_PUBLIC_KEY` | NestJS | Clave pública generada para el proyecto local. |
| `SUPABASE_SERVICE_ROLE_KEY` | Carga de demostración | Clave administrativa. Mantener fuera del navegador. La API en ejecución utiliza su clave pública para Auth. |
| `PORT` y `WEB_ORIGIN` | NestJS | Puerto `3001` y origen `http://localhost:3000`. El servidor escucha en `127.0.0.1`. |
| `NEXT_PUBLIC_API_URL` | Next.js | Por defecto `http://localhost:3001`. Si cambia, define la URL pública en `web/.env.local` antes de compilar y vuelve a generar la web. |

La configuración local de [Supabase](../supabase/config.toml) habilita el registro y desactiva la confirmación por correo para desarrollo. El correo se consulta en [Mailpit](http://localhost:54324). Si `api/.env` ya existe, el generador protege ese archivo. Comprueba que corresponda a esta instalación. Si quedó obsoleto, resguárdalo en una ubicación privada fuera del clon antes de regenerarlo.

## Instalación de demostración

Solo en una base destinada a pruebas, ejecuta lo siguiente.

```bash
npm run demo
npm run validar:historias
```

El [script de demostración](../scripts/demo.mjs) crea dos negocios y cinco cuentas. Las [cuentas de prueba](../README.md#cuentas-de-ejemplo) tienen una contraseña conocida. Para recuperar una copia existente, pasa directamente a la sección siguiente sin crear cuentas.

## Restauración en el equipo nuevo

Mantén detenidas la web y la API. Verifica que el nombre del contenedor corresponda al destino. La copia contiene SQL y datos privados. Solo restaura archivos generados por una instalación de confianza y cuya llave hayas obtenido por el canal acordado.

```bash
npm run db:restore -- "$COPIA" --clave "$LLAVE"
```

Exige los mensajes **Integridad verificada** y **Destino vacío y compatible**. Coteja la fecha, la revisión y la última migración con el registro de origen. Si alguna tabla ya tiene filas, usa otro proyecto vacío. La opción `--aplicar` tampoco permite mezclar ni sobrescribir registros.

```bash
npm run db:restore -- "$COPIA" --clave "$LLAVE" --aplicar
```

El script comprueba la autenticidad de una copia cifrada temporal antes de enviar el SQL al servidor. Verifica las migraciones, las columnas y la versión de Auth. En una transacción bloquea las tablas, vuelve a comprobar que estén vacías y suspende temporalmente los disparadores de aplicación para evitar regenerar solicitudes, folios o nombres de negocio. Conserva las llaves foráneas activas. Antes de confirmar, compara cada tabla con su conteo y huella de origen, invalida enlaces anteriores de recuperación y confirmación, reactiva los disparadores y restaura los siguientes valores de las secuencias. Un error SQL revierte la transacción.

En el esquema ensayado, el resultado esperado es **Restauración confirmada** con 45 tablas. Todas las personas deben iniciar sesión otra vez. Solicita un enlace nuevo si necesitas recuperar una contraseña.

## Arranque y aceptación

Genera los dos componentes y ejecútalos juntos en el equipo nuevo.

```bash
npm run build
npm run start:local
```

Para desarrollar con recarga automática, detén los procesos anteriores y usa `npm run dev`. Si vuelves al modo compilado, ejecuta otra vez `npm run build`. Desde una segunda terminal puedes revisar los servicios.

```bash
curl -fsS http://localhost:3001/health
curl -fsS -o /dev/null http://localhost:3001/docs
curl -fsS -o /dev/null http://localhost:3000/
curl -fsS -o /dev/null http://localhost:3000/restablecer-contrasena
```

| Comprobación | Resultado para aceptar |
|---|---|
| API y conexión a PostgreSQL | `/health` devuelve `{"ok":true}`. La página de OpenAPI carga. |
| Identidad | Un usuario existente inicia sesión con sus credenciales. Aparecen su negocio, rol y asignaciones. En una base de ensayo se puede solicitar una recuperación y revisar Mailpit. |
| Expediente | Abrir un viaje conocido. Comparar folios, kilos de origen y planta, gastos, saldos, historial y una remisión en PDF. Cotejar un XML si existe. |
| Aislamiento | Con una cuenta de otro negocio, el enlace directo al expediente y la descarga del PDF quedan bloqueados. La API responde HTTP 404 en esos accesos. |
| Integridad del proceso | En una instalación de pruebas con el negocio de demostración A, ejecutar `npm run validar:historias` con la API detenida. La prueba revierte sus filas. Los consecutivos de PostgreSQL pueden avanzar. |
| Aceptación del traslado | El responsable registra fecha, revisión, último folio conocido, resultados y equipo que conservará las escrituras. Mantener la copia original hasta validar la nueva. |

**Cambio de equipo.** Autoriza las capturas solo en el equipo aprobado. Dos copias independientes no sincronizan movimientos. Si el destino falla antes de recibir escrituras, detén sus procesos y vuelve a arrancar el origen. Si ya recibió movimientos, respáldalo primero y concilia los cambios antes de regresar. Nunca superpongas dos respaldos.

## Actualización y regreso a la versión anterior

Cierra las escrituras, documenta la revisión en uso y ejecuta `npm run db:backup`. Verifica el respaldo. Con un árbol de trabajo limpio y una copia aceptada, actualiza la rama.

```bash
git status --short --branch
git switch main
git pull --ff-only origin main
npm ci
npm run db:start
npm run db:migrate
npm run build
npm run start:local
```

Si las migraciones avanzaron, volver a una revisión anterior de Git solo cambia los archivos. Para recuperar la versión anterior de la base, levanta un proyecto vacío en la revisión registrada y restaura su respaldo. Conserva la instalación que falló hasta explicar el incidente. Para una parada normal usa `Ctrl+C` y `npm exec -- supabase stop`. Evita `db reset`, la eliminación de volúmenes y las opciones de borrado durante una recuperación.

### Ensayo en el mismo equipo

Lo más sencillo es usar otro equipo limpio. Para un ensayo en el mismo motor de Docker se requiere además **otro identificador de proyecto**. Duplicar la carpeta con el mismo `project_id` puede reutilizar la base de origen.

1. Crea un segundo clon temporal, entra en él y selecciona la revisión del respaldo. Ejecuta `npm ci`. Mantén el archivo `api/.env` de origen en su ubicación original.
2. Solo en la copia de ensayo ajusta `supabase/config.toml`. Usa un identificador único como `ponitero-ensayo-01`. En las secciones existentes cambia `api.port` a `55321` y `db.port` a `55322`. Agrega `shadow_port = 55320` bajo `[db]`. Usa estos puertos adicionales libres en sus secciones correspondientes.

```toml
[studio]
port = 55323

[local_smtp]
port = 55324

[analytics]
port = 55327
```

3. Para este ensayo reducido ejecuta los siguientes comandos. El perfil omite Studio y varios servicios auxiliares. Auth, correo, API local, Storage y PostgreSQL quedan disponibles.

```bash
npm run db:start -- --exclude realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npm run db:configure
npm run db:migrate
```

4. Confirma el contenedor `supabase_db_ponitero-ensayo-01` y los puertos propios de la copia antes de [restaurar](#restauración-en-el-equipo-nuevo). Detén la API y la web originales si vas a reutilizar 3000 y 3001. Evita dos sesiones simultáneas del navegador sobre distintos destinos con el mismo origen.
5. Completa la aceptación. Al terminar, detén el entorno de ensayo por su identificador con `npm exec -- supabase stop --project-id ponitero-ensayo-01`. Retira los datos de ensayo de acuerdo con su autorización de custodia y conserva únicamente los respaldos previstos. Nunca publiques los cambios locales de puertos ni las variables del ensayo.

## Operación y diagnóstico

| Síntoma | Acción |
|---|---|
| Docker no responde o el contexto indica TCP o SSH | Arranca el motor local. Comprueba `docker context show`, `docker version` y `docker ps`. El script admite sockets locales Unix o canalizaciones locales de Docker. |
| Un puerto está ocupado | Identifica el proceso o contenedor. Detén únicamente el proyecto que corresponda o usa el esquema de ensayo. |
| `db:configure` indica que el archivo existe | Conserva el archivo si ya corresponde a este entorno. Si cambiaste de proyecto, guarda el anterior fuera del repositorio y vuelve a configurar. |
| El esquema difiere o faltan migraciones | Compara la revisión del respaldo, `package-lock.json`, la versión de Auth y la lista de migraciones. Construye un destino vacío compatible antes de actualizar a una rama más reciente. |
| Llave incorrecta o respaldo alterado | Recupera el par original. Comprueba la transferencia y repite la verificación de solo lectura. |
| Destino ocupado | Confirma el `project_id`. Crea un entorno vacío independiente, sin ejecutar `demo`. |
| Falló PostgreSQL durante la carga | Revisa la causa en el equipo protegido, restricciones, bloqueos y espacio libre. Verifica el estado con el comando sin `--aplicar` antes de reintentar. Si se perdió la conexión durante la confirmación, verifica si ya hay filas. |
| La web carga pero no permite operar | Comprueba `/health`, `SUPABASE_URL`, `WEB_ORIGIN` y `NEXT_PUBLIC_API_URL`. Recompila la web si cambió la URL. Comprueba el estado del negocio y la membresía. |
| No llega el correo de recuperación | En local revisa Mailpit, la plantilla, `auth.site_url` y el puerto de la web. Solicita un enlace nuevo después de restaurar. |

**Rutina propuesta.** Crear una copia al final de cada jornada y antes de migraciones o traslados. Registrar el resultado y mantener una copia cifrada en otro medio, con la llave en custodia independiente. Probar periódicamente una restauración completa en aislamiento. La antigüedad del último respaldo válido determina cuántos movimientos pueden perderse. Mide el tiempo desde el arranque de una instalación vacía hasta la aceptación. La frecuencia, retención y tiempos objetivo quedan a cargo del responsable de la operación. El repositorio incluye comandos manuales.

## Preparación para un despliegue público

El alcance validado es la instalación local y su recuperación. La [arquitectura prevista](analisis-funcional.md#9-arquitectura-aprobada-y-ejecución-local) considera Vercel, Railway y Supabase administrado. Antes de abrir el sistema a clientes, prepara un ambiente de pruebas separado y resuelve estas condiciones.

| Capa | Preparación y criterio de salida |
|---|---|
| Base e identidad | Crear proyectos independientes para pruebas y producción. Aplicar las migraciones en orden con una cuenta autorizada. Definir el alta segura del primer Superadministrador, correo transaccional, confirmaciones, URL de recuperación, respaldos y ensayos de recuperación. Evitar cargar cuentas de demostración. |
| API | Construir desde la raíz con `npm ci` y `npm run build -w api`. El ejecutable es `node api/dist/main.js` con las variables inyectadas por el entorno. El código escucha en la interfaz de bucle local. Un alojamiento que requiera escuchar en otra interfaz necesita un adaptador o un cambio de configuración probado antes de publicarse. Verificar la ruta de salud y el acceso de la API a Auth y PostgreSQL. |
| Web | Configurar la URL HTTPS de la API en `NEXT_PUBLIC_API_URL` antes de `npm run build -w web`. Usar `web` como aplicación Next.js del monorepositorio. Alinear `WEB_ORIGIN` con el dominio de la web y validar recuperación desde el dominio definitivo. |
| Red y secretos | Usar HTTPS, controles de acceso, límites de carga y protección de las interfaces administrativas. Publicar únicamente los servicios previstos. Mantener los secretos en el gestor del entorno. Para un servidor propio, revisar la [guía de alojamiento de Next.js](https://nextjs.org/docs/app/guides/self-hosting). |
| Operación | Registrar versiones, migraciones y aprobaciones. Supervisar disponibilidad, errores de autenticación, capacidad de disco y vigencia de copias. Ejecutar las pruebas de negocio, aislamiento y recuperación en pruebas antes del cambio. |

El restaurador de este repositorio trabaja con Docker y los permisos internos de Supabase local. Una migración a Supabase administrado requiere su propio procedimiento de cuentas, permisos y datos. La publicación en Git por sí sola no crea servicios ni transfiere datos de los negocios.
