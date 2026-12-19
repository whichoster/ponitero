import 'reflect-metadata';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException,
  Delete, Get, Headers, HttpCode, Logger, Module, NotFoundException, Param, Patch, Post, Query as ParamQuery, StreamableFile, UnauthorizedException,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { ApiBearerAuth, ApiBody, DocumentBuilder, SwaggerModule, type SchemaObject } from '@nestjs/swagger';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { z } from 'zod';
import { apertura, acuerdosDeApertura, crearViaje, vehiculo, verificarPlacas } from './apertura';
import { borradoresAlCierre, expediente, operacion, registrarOperacion } from './operacion';
import { borradorRemision, cargaRemision, fichaFacturacion, pdfRemision } from './facturacion';
import { documentosCompra, guardarRemisionCompra, operacionRemisionCompra } from './remisiones-compra';
import { antecedentesCancelacion, gestionCancelacion, registrarCancelacion, respaldosRevision } from './cancelaciones';
import { guardarSaldo, guardarTraslado, moverSaldo, opcionesTraslado, saldosOperativos, trasladar } from './saldos-operativos';
import { cargarXml, evidencia, expedienteFiscal, guardarEvidencia, guardarXml, relacionarXml, vincularXml } from './expediente-archivos';
import { periodoReporte, reporteNegocio } from './reportes-negocio';
import { avisosGastosVigentes } from './reportes-compra';
import { previsualizarReversion } from './reversiones-cobranza';
import { cobro, estadoCobranza, registrarCobro } from './cobranza';

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error('Falta la variable ' + name);
  return value;
}

const auth = () => createClient(env('SUPABASE_URL'), env('SUPABASE_PUBLIC_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
}).auth;
const db = postgres(env('DATABASE_URL'), { prepare: false });
type Query = postgres.Sql | postgres.TransactionSql;
const uuid = z.uuid();
const email = z.email().max(254);
const credentials = z.object({ email, password: z.string().min(8).max(72) });
const solicitudRecuperacion = z.object({ email });
const cambioConRecuperacion = z.object({
  tokenHash: z.string().regex(/^[a-zA-Z0-9_-]{20,256}$/),
  password: credentials.shape.password.refine(value => Buffer.byteLength(value, 'utf8') <= 72,
    'La contraseña supera la longitud máxima permitida.'),
});
const registroCuenta = credentials.extend({
  nombre: z.string().trim().min(2).max(150),
  alias: z.string().trim().min(1).max(80),
  negocio: uuid,
  rolSolicitado: z.enum(['estibador','encargado','administrador']),
});
const businessInput = z.object({ name: z.string().trim().min(2).max(100) });
const reasonInput = z.string().trim().min(3).max(300);
const statusInput = z.object({ status: z.enum(['aprobado', 'suspendido']), reason: reasonInput });
const memberInput = z.object({
  email, role: z.enum(['administrador', 'encargado', 'estibador']), reason: reasonInput,
  canManageWorkers: z.boolean().optional(),
});
const permissionInput = z.object({ canManageWorkers: z.boolean(), reason: reasonInput });
const permisosOperativos = z.object({
  solicitarViajes: z.boolean(), capturarTickets: z.boolean(), capturarGastos: z.boolean(), revisarOperaciones: z.boolean(),
});
const editarOperativo = permisosOperativos.extend({
  role: z.enum(['administrador','encargado','estibador']), reason: reasonInput, canManageWorkers:z.boolean().optional(),
});
const resolverAcceso = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('aprobar') }),
  z.object({ accion: z.literal('rechazar'), motivo: reasonInput }),
]);
const transferir = z.object({ email, reason: reasonInput, confirm: z.literal(true) });

function esOperativo(rol: string) {
  return rol === 'encargado' || rol === 'estibador';
}
const removalInput = z.object({ reason: reasonInput });
const deletionInput = removalInput.extend({ confirm: z.literal(true) });
const bulkRemoval = removalInput.extend({ userIds: z.array(uuid).min(1).refine(ids => new Set(ids).size === ids.length) });
const revisionBase = z.object({ version: z.number().int().positive() });
const solicitudViaje = apertura.extend({ encargadoId:uuid.nullable().optional() });
const reviewInput = z.discriminatedUnion('action', [
  revisionBase.extend({ action:z.literal('editar'),datos:apertura }),
  revisionBase.extend({ action:z.literal('tomar') }),
  revisionBase.extend({ action: z.literal('aprobar'), datos: apertura.optional(), asignarme:z.boolean().optional() }),
  revisionBase.extend({ action: z.literal('devolver'), reason: reasonInput, datos: apertura.optional() }),
  revisionBase.extend({ action: z.literal('cancelar'), reason: reasonInput, confirm: z.literal(true) }),
]);
const reassignmentInput = removalInput.extend({ userId: uuid });
const assignmentInput = z.object({ userId: uuid });
const input = (schema: z.ZodType) => ApiBody({ schema: z.toJSONSchema(schema) as SchemaObject });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException('Revisa los datos ingresados.');
  return result.data;
}

async function actor(header: string | undefined) {
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Inicia sesión.');
  const { data, error } = await auth().getUser(header.slice(7));
  if (error || !data.user) throw new UnauthorizedException('La sesión no es válida.');
  return data.user;
}

async function isSuper(sql: Query, userId: string) {
  const [row] = await sql`select 1 from campo.platform_admins where user_id=${userId}`;
  return Boolean(row);
}

async function audit(sql: Query, businessId: string, actorId: string, action: string, details: postgres.JSONValue) {
  await sql`insert into campo.audit (business_id, actor_id, action, details,privado_super)
    values (${businessId}, ${actorId}, ${action}, ${sql.json(details)},
      exists(select 1 from campo.platform_admins where user_id=${actorId}))`;
}

async function access(sql: Query, businessId: string, userId: string, write: boolean | 'exclusive' = false, lock = false) {
  const superAdmin = await isSuper(sql, userId);
  const [business] = lock || write === 'exclusive'
    ? await sql`select status,owner_id from campo.businesses where id=${businessId} and deleted_at is null for update`
    : await sql`select status,owner_id from campo.businesses where id=${businessId} and deleted_at is null for share`;
  const [member] = await sql`select role,can_manage_workers,solicitar_viajes,capturar_tickets,capturar_gastos,revisar_operaciones from campo.members
    where business_id=${businessId} and user_id=${userId}`;
  if (!business || (!superAdmin && !member)) throw new NotFoundException('Negocio no encontrado.');
  if (!superAdmin && business.status !== 'aprobado' && write !== 'exclusive') {
    throw new ForbiddenException('El negocio requiere aprobación.');
  }
  const role = superAdmin ? 'superadministrador' : business.owner_id === userId ? 'dueno' : member.role;
  if (write && esOperativo(role)) throw new ForbiddenException('Operación reservada al administrador.');
  return { role, canManageWorkers: superAdmin || role === 'dueno' || Boolean(member?.can_manage_workers), status: business.status,
    permisos: { solicitarViajes: Boolean(member?.solicitar_viajes), capturarTickets: Boolean(member?.capturar_tickets),
      capturarGastos: Boolean(member?.capturar_gastos), revisarOperaciones: role === 'encargado' && Boolean(member?.revisar_operaciones) } };
}

function gastosVisibles(gastos: postgres.Row[]) {
  return gastos.map(({ id, ticket, concepto, fecha, beneficiario, importe, estado, cantidad, tarifa, tarifa_unitaria, motivo_resolucion, requiere_revision_ticket }) =>
    ({ id, ticket, concepto, fecha, beneficiario, importe, estado, cantidad, tarifa, tarifa_unitaria, motivo_resolucion, requiere_revision_ticket }));
}

function conflict(error: unknown): never {
  if (error instanceof postgres.PostgresError && error.code === '23505') {
    if (['compras_negocio_folio_key','compras_negocio_folio_activo_key'].includes(error.constraint_name ?? '')) {
      throw new ConflictException('Ese Folio de compra ya corresponde a un ticket activo de este negocio.');
    }
    if (error.constraint_name === 'gastos_ticket_concepto_key') {
      throw new ConflictException('Ya existe un gasto de este concepto para el Folio de compra. Revisa el registro existente.');
    }
    if (error.constraint_name === 'xml_fiscal_pkey') throw new ConflictException('Este UUID ya se encuentra en el expediente fiscal del negocio.');
    throw new ConflictException('Ya existe un registro con esos datos.');
  }
  throw error;
}

@Controller()
class CampoController {
  @Get('health')
  async health() {
    await db`select 1`;
    return { ok: true };
  }

  @Get('auth/negocios')
  async negociosParaRegistro() {
    return db`select id,name from campo.businesses where status='aprobado' and deleted_at is null order by lower(name),id`;
  }

  @Post('auth/register')
  @input(registroCuenta)
  async register(@Body() body: unknown) {
    const { email, password, nombre, alias, negocio, rolSolicitado } = parse(registroCuenta, body);
    const [disponible] = await db`select 1 from campo.businesses where id=${negocio} and status='aprobado' and deleted_at is null`;
    if (!disponible) throw new BadRequestException('El negocio seleccionado no está disponible.');
    const { error } = await auth().signUp({ email, password,
      options: { data: { nombre, alias, negocio_solicitado: negocio, rol_solicitado: rolSolicitado } } });
    if (error) throw new BadRequestException('No se pudo registrar la cuenta.');
    return { message: 'Cuenta registrada. Confirma tu correo si se requiere. La solicitud de acceso queda pendiente.' };
  }

  @Post('auth/login')
  @HttpCode(200)
  @input(credentials)
  async login(@Body() body: unknown) {
    const { email, password } = parse(credentials, body);
    const { data, error } = await auth().signInWithPassword({ email, password });
    if (error || !data.session) throw new UnauthorizedException('Correo o contraseña incorrectos.');
    return { accessToken: data.session.access_token };
  }

  @Post('auth/password-recovery')
  @HttpCode(200)
  @input(solicitudRecuperacion)
  async solicitarRecuperacion(@Body() body: unknown) {
    const datos = parse(solicitudRecuperacion, body);
    const { error } = await auth().resetPasswordForEmail(datos.email);
    if (error && error.status !== 429) {
      Logger.warn('Supabase Auth no pudo procesar una solicitud de recuperación.', CampoController.name);
    }
    return { message: 'Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.' };
  }

  @Post('auth/password-recovery/confirm')
  @HttpCode(200)
  @input(cambioConRecuperacion)
  async confirmarRecuperacion(@Body() body: unknown) {
    const { tokenHash, password } = parse(cambioConRecuperacion, body);
    const cliente = auth();
    const { data, error } = await cliente.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
    if (error || !data.session) throw new BadRequestException('El enlace venció, ya se usó o no es válido. Solicita uno nuevo.');
    const cambio = await cliente.updateUser({ password });
    await cliente.signOut({ scope: 'local' });
    if (cambio.error) throw new BadRequestException(cambio.error.code === 'same_password'
      ? 'Elige una contraseña distinta a la anterior. Solicita un enlace nuevo para continuar.'
      : 'No se pudo actualizar la contraseña. Solicita un enlace nuevo para intentarlo.');
    return { message: 'Contraseña actualizada. Ya puedes iniciar sesión.' };
  }

  @Get('me')
  @ApiBearerAuth()
  async me(@Headers('authorization') header: string) {
    const user = await actor(header);
    const superAdmin = await isSuper(db, user.id);
    const rows = await db`select b.id,b.name,b.status,case when b.owner_id=${user.id} then 'dueno' else m.role end role from campo.businesses b
      left join campo.members m on m.business_id=b.id and m.user_id=${user.id}
      where b.deleted_at is null and (${superAdmin} or m.user_id is not null) order by b.created_at desc`;
    const [solicitudAcceso] = await db`select s.estado,s.rol,s.motivo,b.name negocio
      from campo.solicitudes_acceso s join campo.businesses b on b.id=s.negocio
      where s.usuario=${user.id} order by s.creada_en desc limit 1`;
    return {
      email: user.email, superAdmin,
      solicitudAcceso: solicitudAcceso ?? null,
      canRegisterBusiness: !superAdmin && !rows.some(item => ['administrador','dueno'].includes(item.role)),
      businesses: rows.map(item => ({
        ...item,
        canDelete: superAdmin || item.role === 'dueno',
        canOpen: superAdmin || item.status === 'aprobado',
        nextStatus: superAdmin ? (item.status === 'aprobado' ? 'suspendido' : 'aprobado') : null,
      })),
    };
  }

  @Post('businesses')
  @ApiBearerAuth()
  @input(businessInput)
  async registerBusiness(@Headers('authorization') header: string, @Body() body: unknown) {
    const user = await actor(header);
    const { name } = parse(businessInput, body);
    return db.begin(async sql => {
      const [business] = await sql`insert into campo.businesses (name,owner_id)
        values (${name},${user.id}) returning id,name,status`;
      await sql`insert into campo.members (business_id,user_id,role) values (${business.id},${user.id},'administrador')`;
      await audit(sql, business.id, user.id, 'registro', { name });
      return business;
    }).catch(async error => {
      if (error instanceof postgres.PostgresError && error.code === '23505') {
        const match = await this.nameMatch(name, user.id);
        if (match.duplicate) throw new ConflictException(match);
      }
      conflict(error);
    });
  }

  @Post('businesses/name-check')
  @HttpCode(200)
  @ApiBearerAuth()
  @input(businessInput)
  async checkName(@Headers('authorization') header: string, @Body() body: unknown) {
    const user = await actor(header);
    return this.nameMatch(parse(businessInput, body).name, user.id);
  }

  private async nameMatch(name: string, userId: string) {
    const superAdmin = await isSuper(db, userId);
    const [row] = await db`select b.id, (${superAdmin} or m.user_id is not null) accessible
      from campo.businesses b left join campo.members m on m.business_id=b.id and m.user_id=${userId}
      where b.deleted_at is null and campo.business_name_key(b.name)=campo.business_name_key(${name})
      order by accessible desc, b.created_at, b.id limit 1`;
    return {
      duplicate: Boolean(row),
      existingId: row?.accessible ? row.id : null,
      message: row ? 'Ya existe un negocio con ese nombre.' : '',
    };
  }

  @Delete('businesses/:id')
  @ApiBearerAuth()
  @input(deletionInput)
  async deleteBusiness(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const { reason } = parse(deletionInput, body);
    return db.begin(async sql => {
      const { role } = await access(sql, businessId, user.id, 'exclusive');
      if (role !== 'dueno' && role !== 'superadministrador') {
        throw new ForbiddenException('Solo el Dueño del negocio o el Superadministrador puede eliminarlo.');
      }
      await sql`update campo.businesses set deleted_at=now() where id=${businessId}`;
      await audit(sql, businessId, user.id, 'eliminacion_negocio', { reason });
      return { ok: true };
    });
  }

  @Get('platform/businesses')
  @ApiBearerAuth()
  async negociosPlataforma(@Headers('authorization') header: string) {
    const user = await actor(header);
    return db.begin(async sql => {
      if (!await isSuper(sql, user.id)) throw new ForbiddenException('Solo el superadministrador puede consultar la gestión de negocios.');
      return sql`select b.id,b.name,b.status,u.email titular,
        (b.created_at at time zone 'America/Mexico_City')::date::text fecha,
        (select count(*)::int from campo.solicitudes_acceso s
          where s.negocio=b.id and s.estado='pendiente') solicitudes
        from campo.businesses b left join auth.users u on u.id=b.owner_id
        where b.deleted_at is null and b.status in ('pendiente','aprobado')
        order by case when b.status='pendiente' then 0 else 1 end,b.created_at desc,b.id`;
    });
  }

  @Get('platform/businesses/deleted')
  @ApiBearerAuth()
  async negociosEliminados(@Headers('authorization') header: string) {
    const user = await actor(header);
    return db.begin(async sql => {
      if (!await isSuper(sql, user.id)) throw new ForbiddenException('Solo el superadministrador puede consultar los negocios eliminados.');
      return sql`select b.id,b.name,b.status,titular.email titular,b.deleted_at,
        responsable.email responsable,baja.details->>'reason' motivo
        from campo.businesses b
        left join auth.users titular on titular.id=b.owner_id
        left join lateral (
          select a.actor_id,a.details from campo.audit a
          where a.business_id=b.id and a.action='eliminacion_negocio' order by a.id desc limit 1
        ) baja on true
        left join auth.users responsable on responsable.id=baja.actor_id
        where b.deleted_at is not null order by b.deleted_at desc,b.id`;
    });
  }

  @Post('platform/businesses/:id/restore')
  @ApiBearerAuth()
  @input(deletionInput)
  async restaurarNegocio(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const { reason } = parse(deletionInput, body);
    return db.begin(async sql => {
      if (!await isSuper(sql, user.id)) throw new ForbiddenException('Solo el superadministrador puede restaurar negocios.');
      const [anterior] = await sql`select status,deleted_at from campo.businesses where id=${negocio} for update`;
      if (!anterior) throw new NotFoundException('Negocio no encontrado.');
      if (!anterior.deleted_at) throw new ConflictException({ codigo:'negocio_ya_restaurado', message:'El negocio ya fue restaurado.' });
      const [restaurado] = await sql`update campo.businesses set deleted_at=null where id=${negocio} returning id,name,status`;
      await audit(sql, negocio, user.id, 'restauracion_negocio',
        { reason, status: anterior.status, deleted_at: anterior.deleted_at });
      return restaurado;
    }).catch(error => {
      if (error instanceof postgres.PostgresError && error.code === '23505') {
        if (error.constraint_name === 'businesses_active_owner') {
          throw new ConflictException('El titular ya tiene otro negocio vigente.');
        }
        if (error.constraint_name === 'businesses_active_name') {
          throw new ConflictException('Ya hay un negocio vigente con ese nombre.');
        }
      }
      throw error;
    });
  }

  @Patch('businesses/:id/status')
  @ApiBearerAuth()
  @input(statusInput)
  async status(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const { status, reason } = parse(statusInput, body);
    return db.begin(async sql => {
      if (!await isSuper(sql, user.id)) throw new ForbiddenException('Solo el superadministrador puede cambiar el estado.');
      const [current] = await sql`select status,owner_id from campo.businesses where id=${businessId} and deleted_at is null for update`;
      if (!current) throw new NotFoundException('Negocio no encontrado.');
      if (current.status === status || (current.status === 'pendiente' && status === 'suspendido')) {
        throw new ConflictException('Ese cambio de estado no está disponible.');
      }
      const [updated] = await sql`update campo.businesses set status=${status}
        where id=${businessId} returning id,name,status`;
      await audit(sql, businessId, user.id, 'estado_negocio', { previous: current.status, status, reason });
      return updated;
    });
  }

  @Get('businesses/:id/cobranza')
  @ApiBearerAuth()
  async cobrarEstado(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    return db.begin('isolation level repeatable read', async sql => {
      await access(sql, negocio, user.id, true);
      return estadoCobranza(sql, negocio);
    });
  }

  @Post('businesses/:id/cobranza')
  @ApiBearerAuth()
  @input(cobro)
  async cobrarRegistro(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const datos = parse(cobro, body);
    return db.begin(async sql => {
      await access(sql, negocio, user.id, true, true);
      if (datos.accion==='revertir' && datos.simular) return previsualizarReversion(sql,negocio,user.id,datos);
      const resultado = await registrarCobro(sql, negocio, datos, user.id);
      await audit(sql, negocio, user.id, 'cobranza_' + datos.accion, { datos, resultado });
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/export')
  @ApiBearerAuth()
  async exportBusiness(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    return db.begin('isolation level repeatable read', async sql => {
      await access(sql, businessId, user.id, true);
      const [negocio] = await sql`select id,name,status from campo.businesses where id=${businessId}`;
      const viajes = await sql`select id,reference,customer,apertura,acuerdos,created_at,
        cerrado_en,reasignado_en from campo.trips where business_id=${businessId} order by created_at,id`;
      const expedientes = [];
      for (const viaje of viajes) {
        expedientes.push({ viaje, expediente: await expediente(sql, viaje.id, false) });
      }
      return { version: 1, negocio, exportado_en: new Date().toISOString(), viajes: expedientes };
    });
  }

  @Get('businesses/:id')
  @ApiBearerAuth()
  async details(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    return db.begin(async sql => {
      const { role, canManageWorkers, permisos } = await access(sql, businessId, user.id);
      const canManageTrips = !esOperativo(role);
      const revisarSolicitudes = role==='encargado' && permisos.revisarOperaciones;
      const trips = await sql`select t.id,t.reference,t.customer, case when ${canManageTrips} then t.apertura end apertura,
        (t.acuerdos is not null) as can_open,
        coalesce(t.apertura ? 'vehiculo', false) as vehicle_assigned, t.reasignado_en, t.cerrado_en, t.cancelado_en,
        cancelacion.motivo motivo_cancelacion,cancelacion.email responsable_cancelacion,
        (t.cerrado_en is null and t.reasignado_en is null and t.cancelado_en is null) as can_assign_vehicle,
        coalesce((
          select jsonb_object_agg(key,value) from jsonb_each(coalesce(t.apertura,t.acuerdos))
          where key in ('chofer','placas','vehiculo','canastos','tara')
        ), '{}'::jsonb) as vehicle,
        case when ${canManageTrips} then
          array(select a.user_id from campo.assignments a where a.trip_id=t.id order by a.user_id)
        else array[]::uuid[] end assigned
        from campo.trips t
        left join lateral (
          select coalesce(a.details->>'reason',a.details->'datos'->>'motivo') motivo,u.email
          from campo.audit a join auth.users u on u.id=a.actor_id
          where t.cancelado_en is not null and a.business_id=t.business_id
            and (not a.privado_super or ${role==='superadministrador'})
            and ((a.action='cancelarViaje' and a.details->>'tripId'=t.id::text)
              or (a.action='cancelacion_aprobar' and a.details->>'viaje'=t.id::text))
          order by a.id desc limit 1
        ) cancelacion on true
        where t.business_id=${businessId} and
        (${canManageTrips} or exists (
          select 1 from campo.assignments a where a.trip_id=t.id and a.user_id=${user.id}
        )) order by t.created_at desc`;
      const members = canManageTrips ? await sql`select m.user_id,u.email,m.role,m.can_manage_workers from campo.members m
        join auth.users u on u.id=m.user_id where m.business_id=${businessId}
          and m.role in ('encargado','estibador') order by u.email` : [];
      const history = canManageTrips ? await sql`select a.id,a.action,a.details,a.created_at,u.email
        from campo.audit a join auth.users u on u.id=a.actor_id
        where a.business_id=${businessId} and (not a.privado_super or ${role === 'superadministrador'}) order by a.id desc limit 50` : [];
      const requests = await sql`select r.id,r.datos,r.status,r.reason,r.trip_id,r.version,r.source_trip_id,u.email,r.encargado_id,
          (select coalesce(nullif(a.raw_user_meta_data->>'nombre',''),a.email) from auth.users a where a.id=r.encargado_id) encargado_nombre,
          r.requester_id=${user.id} es_solicitante,
          r.status='pendiente' and (${canManageTrips} or (${revisarSolicitudes} and
            (r.encargado_id is null or r.encargado_id=${user.id}))) puede_revisar,
          r.status='pendiente' and ${revisarSolicitudes} and r.encargado_id is null puede_tomar,
          (select json_agg(json_build_object('id',a.id,'action',a.action,'created_at',a.created_at,
            'email',actor.email,'reason',a.details->>'reason') order by a.id)
            from campo.audit a join auth.users actor on actor.id=a.actor_id
            where a.business_id=r.business_id and (not a.privado_super or ${role === 'superadministrador'})
              and a.details->>'requestId'=r.id::text) as history,
          exists(select 1 from campo.members m where m.business_id=r.business_id
            and m.user_id=r.requester_id and m.role in ('encargado','estibador')) as can_approve
        from campo.trip_requests r join auth.users u on u.id=r.requester_id
        where r.business_id=${businessId} and (${canManageTrips} or r.requester_id=${user.id}
          or (${revisarSolicitudes} and (r.encargado_id=${user.id} or (r.encargado_id is null and r.status='pendiente'))))
        order by r.created_at desc`;
      const encargadosSolicitudes = permisos.solicitarViajes && esOperativo(role) ? await sql`
        select m.user_id,coalesce(nullif(u.raw_user_meta_data->>'nombre',''),u.email) nombre
        from campo.members m join auth.users u on u.id=m.user_id
        where m.business_id=${businessId} and m.role='encargado' and m.revisar_operaciones order by nombre` : [];
      return { encargadosSolicitudes,role, canManageTrips, canManageWorkers, permisos, trips, members, history, requests };
    });
  }

  @Get('businesses/:id/members')
  @ApiBearerAuth()
  async listMembers(@Headers('authorization') header: string, @Param('id') id: string, @ParamQuery('page') page?: string) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const requested = parse(z.coerce.number().int().min(1).max(100_000_000), page ?? '1');
    return db.begin(async sql => {
      const { role, canManageWorkers } = await access(sql, businessId, user.id, true);
      const [count] = await sql`select count(*)::int total from campo.members where business_id=${businessId}`;
      const actualPage = Math.min(requested, Math.max(1, Math.ceil(count.total / 20)));
      const superAdmin = role === 'superadministrador';
      const titular = role === 'dueno' || superAdmin;
      const members = await sql`select m.user_id,u.email,m.role,m.can_manage_workers,b.name negocio,
        coalesce(nullif(trim(s.nombre),''),nullif(trim(u.raw_user_meta_data->>'nombre'),'')) nombre,
        coalesce(nullif(trim(s.alias),''),nullif(trim(u.raw_user_meta_data->>'alias'),'')) alias,
        s.rol rol_solicitado,
        m.solicitar_viajes,m.capturar_tickets,m.capturar_gastos,m.revisar_operaciones,
        case when b.owner_id=m.user_id then 'dueno' else m.role end rol_efectivo,
        (m.role in ('encargado','estibador') or (${titular} and b.owner_id<>m.user_id)) can_edit,
        (b.owner_id<>m.user_id and (${titular} or (${canManageWorkers} and m.role in ('encargado','estibador')))) can_remove
        from campo.members m join auth.users u on u.id=m.user_id join campo.businesses b on b.id=m.business_id
        left join campo.solicitudes_acceso s on s.negocio=m.business_id and s.usuario=m.user_id
        where m.business_id=${businessId} order by lower(u.email),m.user_id limit 20 offset ${(actualPage - 1) * 20}`;
      const [dueno] = superAdmin ? await sql`select u.email from campo.businesses b
        join auth.users u on u.id=b.owner_id where b.id=${businessId}` : [];
      return { members, total: count.total, page: actualPage, superAdmin, canAdd: canManageWorkers, canAddAdmin: titular,
        titularActual:dueno?.email ?? null };
    });
  }

  @Get('businesses/:id/members/solicitudes')
  @ApiBearerAuth()
  async solicitudesCuenta(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    return db.begin(async sql => {
      const { role, canManageWorkers } = await access(sql, negocio, user.id, true);
      return sql`select s.usuario,s.nombre,s.alias,s.rol,s.creada_en,u.email,
        u.email_confirmed_at is not null confirmado,
        (${['dueno','superadministrador'].includes(role)} or (${canManageWorkers} and s.rol<>'administrador')) puede_resolver
        from campo.solicitudes_acceso s join auth.users u on u.id=s.usuario
        where s.negocio=${negocio} and s.estado='pendiente' order by s.creada_en,s.usuario`;
    });
  }

  @Post('businesses/:id/members/solicitudes/:usuario')
  @ApiBearerAuth()
  @input(resolverAcceso)
  async resolverSolicitudCuenta(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('usuario') uid: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const usuario = parse(uuid, uid);
    const datos = parse(resolverAcceso, body);
    return db.begin(async sql => {
      await access(sql, negocio, user.id, true, true);
      const [solicitud] = await sql`select s.rol,s.estado,u.email_confirmed_at
        from campo.solicitudes_acceso s join auth.users u on u.id=s.usuario
        where s.negocio=${negocio} and s.usuario=${usuario}`;
      if (!solicitud) throw new NotFoundException('Solicitud no encontrada.');
      await this.memberAccess(sql, negocio, user.id, solicitud.rol);
      if (solicitud.estado !== 'pendiente') throw new ConflictException('La solicitud ya fue resuelta. Recarga la lista.');
      if (datos.accion === 'aprobar') {
        if (!solicitud.email_confirmed_at) throw new ConflictException('La cuenta debe confirmar su correo.');
        await sql`insert into campo.members(business_id,user_id,role,revisar_operaciones)
          values(${negocio},${usuario},${solicitud.rol},${solicitud.rol === 'encargado'})`;
      }
      const estado = datos.accion === 'aprobar' ? 'aprobada' : 'rechazada';
      const motivo = datos.accion === 'rechazar' ? datos.motivo : null;
      await sql`update campo.solicitudes_acceso set estado=${estado},resuelta_por=${user.id},resuelta_en=now(),motivo=${motivo}
        where negocio=${negocio} and usuario=${usuario}`;
      await audit(sql, negocio, user.id, 'solicitud_cuenta_' + estado, { usuario, rol: solicitud.rol, motivo });
      return { estado };
    }).catch(conflict);
  }

  @Patch('businesses/:id/members/:memberId/operativo')
  @ApiBearerAuth()
  @input(editarOperativo)
  async permisosParticipante(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('memberId') uid: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const usuario = parse(uuid, uid);
    const datos = parse(editarOperativo, body);
    return db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id, true, true);
      const [previo] = await sql`select m.role,m.can_manage_workers,m.solicitar_viajes,m.capturar_tickets,m.capturar_gastos,m.revisar_operaciones
        from campo.members m join campo.businesses b on b.id=m.business_id
        where m.business_id=${negocio} and m.user_id=${usuario} and m.user_id<>b.owner_id`;
      if (!previo) throw new NotFoundException('Empleado editable no encontrado.');
      if (role !== 'superadministrador' && (previo.role === 'administrador' || datos.role === 'administrador')) {
        throw new ForbiddenException('Solo el Superadministrador puede cambiar el rol de Administrador.');
      }
      const revisar = datos.role === 'encargado' && datos.revisarOperaciones;
      const gestionar = datos.role === 'administrador' && (datos.canManageWorkers ?? previo.can_manage_workers);
      const [nuevo] = await sql`update campo.members set role=${datos.role},can_manage_workers=${gestionar},
        solicitar_viajes=${datos.solicitarViajes},capturar_tickets=${datos.capturarTickets},
        capturar_gastos=${datos.capturarGastos},revisar_operaciones=${revisar}
        where business_id=${negocio} and user_id=${usuario}
        returning role,can_manage_workers,solicitar_viajes,capturar_tickets,capturar_gastos,revisar_operaciones`;
      const porRevisar = previo.role === 'encargado' && datos.role === 'estibador' ? await sql`
        select t.id,t.reference from campo.assignments a join campo.trips t on t.id=a.trip_id
        where a.business_id=${negocio} and a.user_id=${usuario} and t.cerrado_en is null
          and t.reasignado_en is null and t.cancelado_en is null order by t.reference` : [];
      await audit(sql, negocio, user.id, 'cambio_permiso_operativo', { usuario, previo, nuevo, motivo: datos.reason } as postgres.JSONValue);
      return { nuevo, porRevisar };
    });
  }

  @Post('businesses/:id/members/transferir-titularidad')
  @ApiBearerAuth()
  @input(transferir)
  async transferirTitularidad(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const { email, reason } = parse(transferir, body);
    return db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id, true, true);
      if (role !== 'superadministrador') throw new ForbiddenException('Solo el superadministrador puede transferir la titularidad.');
      const [titular] = await sql`select owner_id from campo.businesses where id=${negocio}`;
      const [cuenta] = await sql`select id from auth.users where lower(email)=lower(${email}) and email_confirmed_at is not null`;
      if (!cuenta) throw new NotFoundException('La nueva persona titular debe confirmar su cuenta.');
      if (cuenta.id === titular.owner_id) throw new ConflictException('La cuenta ya es titular del negocio.');
      const [membresia] = await sql`select role from campo.members where business_id=${negocio} and user_id=${cuenta.id}`;
      await sql`insert into campo.members(business_id,user_id,role)
        values(${negocio},${cuenta.id},'administrador')
        on conflict(business_id,user_id) do update set role='administrador',revisar_operaciones=false`;
      await sql`update campo.businesses set owner_id=${cuenta.id} where id=${negocio}`;
      await sql`update campo.solicitudes_acceso set estado='aprobada',resuelta_por=${user.id},resuelta_en=now()
        where negocio=${negocio} and usuario=${cuenta.id} and estado='pendiente'`;
      await audit(sql, negocio, user.id, 'transferir_titularidad', { previo: titular.owner_id, nuevo: cuenta.id, motivo: reason,
        roles: [{ usuario:titular.owner_id, previo:'dueno', nuevo:'administrador' },
          { usuario:cuenta.id, previo:membresia?.role ?? null, nuevo:'dueno' }] });
      return { ok: true };
    }).catch(conflict);
  }

  @Post('businesses/:id/members/bulk-removal')
  @ApiBearerAuth()
  @input(bulkRemoval)
  async bulkRemove(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const { userIds, reason } = parse(bulkRemoval, body);
    return this.removeMembers(parse(uuid, id), user.id, userIds, reason);
  }

  @Post('businesses/:id/members')
  @ApiBearerAuth()
  @input(memberInput)
  async member(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const { email, role, reason, canManageWorkers = false } = parse(memberInput, body);
    return db.begin(async sql => {
      await this.memberAccess(sql, businessId, user.id, role);
      const [account] = await sql`select id,email from auth.users
        where lower(email)=lower(${email}) and email_confirmed_at is not null`;
      if (!account) throw new NotFoundException('La persona debe crear y confirmar su cuenta primero.');
      await sql`insert into campo.members (business_id,user_id,role,can_manage_workers,revisar_operaciones)
        values (${businessId},${account.id},${role},${role === 'administrador' && canManageWorkers},${role === 'encargado'})`;
      await sql`update campo.solicitudes_acceso set estado='aprobada',resuelta_por=${user.id},resuelta_en=now()
        where negocio=${businessId} and usuario=${account.id} and estado='pendiente' and rol=${role}`;
      await audit(sql, businessId, user.id, 'alta_' + role, { userId: account.id, email: account.email, reason, canManageWorkers });
      return account;
    }).catch(conflict);
  }

  @Patch('businesses/:id/members/:memberId')
  @ApiBearerAuth()
  @input(permissionInput)
  async memberPermission(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('memberId') memberId: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const target = parse(uuid, memberId);
    const { canManageWorkers, reason } = parse(permissionInput, body);
    return db.begin(async sql => {
      await this.memberAccess(sql, businessId, user.id, 'administrador');
      const [updated] = await sql`update campo.members set can_manage_workers=${canManageWorkers}
        where business_id=${businessId} and user_id=${target} and role='administrador' and user_id<>(select owner_id from campo.businesses where id=${businessId}) returning user_id`;
      if (!updated) throw new NotFoundException('Administrador no encontrado.');
      await audit(sql, businessId, user.id, 'permiso_encargados', { userId: target, canManageWorkers, reason });
      return { ok: true };
    });
  }

  @Delete('businesses/:id/members/:memberId')
  @ApiBearerAuth()
  @input(removalInput)
  async removeMember(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('memberId') memberId: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const target = parse(uuid, memberId);
    const { reason } = parse(removalInput, body);
    return this.removeMembers(businessId, user.id, [target], reason);
  }

  private async removeMembers(businessId: string, actorId: string, userIds: string[], reason: string) {
    return db.begin(async sql => {
      const { role, canManageWorkers, status } = await access(sql, businessId, actorId, 'exclusive');
      const members = await sql`select user_id,role from campo.members
        where business_id=${businessId} and user_id=any(${userIds}::uuid[])`;
      if (members.length !== userIds.length) throw new NotFoundException('Algún empleado ya no pertenece al negocio.');
      const [titular] = await sql`select owner_id from campo.businesses where id=${businessId}`;
      if (userIds.includes(titular.owner_id)) throw new ConflictException('Transfiere la titularidad antes de dar de baja al Dueño.');
      if (!['superadministrador','dueno'].includes(role) &&
        (status !== 'aprobado' || !canManageWorkers || members.some(member => !esOperativo(member.role)))) {
        throw new ForbiddenException('No tienes permiso para dar de baja a todos los empleados seleccionados.');
      }
      const assignments = await sql`delete from campo.assignments where business_id=${businessId}
        and user_id=any(${userIds}::uuid[]) returning user_id,trip_id`;
      await sql`delete from campo.members where business_id=${businessId} and user_id=any(${userIds}::uuid[])`;
      for (const member of members) {
        await audit(sql, businessId, actorId, 'baja_' + member.role, {
          userId: member.user_id, reason, tripIds: assignments.filter(item => item.user_id === member.user_id).map(item => item.trip_id),
        });
      }
      return { ok: true };
    });
  }

  private async memberAccess(sql: Query, businessId: string, userId: string, targetRole: string) {
    const { role, canManageWorkers, status } = await access(sql, businessId, userId, 'exclusive');
    if (role === 'superadministrador' || (role === 'dueno' && status === 'aprobado')) return;
    if (esOperativo(role) || !esOperativo(targetRole) || !canManageWorkers || status !== 'aprobado') {
      throw new ForbiddenException('No tienes permiso para gestionar esa cuenta en este negocio.');
    }
  }

  @Post('businesses/:id/trips')
  @ApiBearerAuth()
  @input(apertura)
  async trip(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const datos = parse(apertura, body);
    return db.begin(async sql => {
      await access(sql, businessId, user.id, true, true);
      const trip = await crearViaje(sql, businessId, datos);
      await audit(sql, businessId, user.id, 'alta_viaje', { tripId: trip.id, reference: trip.reference });
      return trip;
    }).catch(conflict);
  }

  @Patch('businesses/:id/trips/:tripId/opening')
  @ApiBearerAuth()
  @input(apertura)
  async completeOpening(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') trip: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const tripId = parse(uuid, trip);
    return db.begin(async sql => {
      await access(sql, businessId, user.id, true, true);
      const actual = await this.verifyTrip(sql, businessId, tripId, user.id, 'administrador');
      const asignado = vehiculo.safeParse(actual.apertura);
      const datos = parse(apertura, asignado.success ? { ...(body as object), ...asignado.data, tara: asignado.data.tara } : body);
      await verificarPlacas(sql, businessId, datos.placas, tripId);
      const [updated] = await sql`update campo.trips set apertura=${sql.json(datos)},
        acuerdos=${sql.json(acuerdosDeApertura(datos))}
        where business_id=${businessId} and id=${tripId} and reference=${datos.reference ?? null}
          and customer=${datos.customer} and acuerdos is null and cerrado_en is null and reasignado_en is null and cancelado_en is null returning id`;
      if (!updated) throw new ConflictException('El viaje no está disponible para completar la apertura.');
      await audit(sql, businessId, user.id, 'apertura_viaje', { tripId });
      return updated;
    });
  }

  @Patch('businesses/:id/trips/:tripId/vehicle')
  @ApiBearerAuth()
  @input(vehiculo)
  async assignVehicle(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') trip: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const tripId = parse(uuid, trip);
    const datos = parse(vehiculo, body);
    return db.begin(async sql => {
      const { role } = await access(sql, businessId, user.id, false, true);
      const actual = await this.verifyTrip(sql, businessId, tripId, user.id, role);
      if (actual.cerrado_en || actual.reasignado_en || actual.cancelado_en || vehiculo.safeParse(actual.apertura).success) {
        throw new ConflictException('El viaje está cerrado o ya tiene un vehículo asignado.');
      }
      await verificarPlacas(sql, businessId, datos.placas, tripId);
      await sql`update campo.trips set apertura=coalesce(apertura,'{}'::jsonb) || ${sql.json(datos)} where id=${tripId}`;
      await audit(sql, businessId, user.id, 'asignacion_vehiculo', { tripId, datos });
      return { ok: true };
    }).catch(conflict);
  }

  @Post('businesses/:id/trip-requests')
  @ApiBearerAuth()
  @input(solicitudViaje)
  async requestTrip(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const { encargadoId,...datos } = parse(solicitudViaje, body);
    return db.begin(async sql => {
      const { role, permisos } = await access(sql, businessId, user.id);
      if (!esOperativo(role) || !permisos.solicitarViajes) throw new ForbiddenException('Solo los encargados pueden solicitar viajes.');
      if (encargadoId && !(await sql`select 1 from campo.members where business_id=${businessId}
        and user_id=${encargadoId} and role='encargado' and revisar_operaciones`).length) {
        throw new BadRequestException('Selecciona un Encargado autorizado de este negocio.');
      }
      await verificarPlacas(sql, businessId, datos.placas);
      const [request] = await sql`insert into campo.trip_requests (business_id,requester_id,datos,encargado_id)
        values (${businessId},${user.id},${sql.json(datos)},${encargadoId ?? null}) returning id,status`;
      await audit(sql, businessId, user.id, 'envio_solicitud_viaje', { requestId: request.id, encargadoId:encargadoId ?? null, datos });
      return request;
    });
  }

  @Patch('businesses/:id/trip-requests/:requestId')
  @ApiBearerAuth()
  @input(solicitudViaje)
  async resubmitTrip(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('requestId') request: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const requestId = parse(uuid, request);
    const { encargadoId,...datos } = parse(solicitudViaje, body);
    return db.begin(async sql => {
      const { role, permisos } = await access(sql, businessId, user.id);
      if (!esOperativo(role) || !permisos.solicitarViajes) throw new ForbiddenException('Solo el encargado puede reenviar su solicitud.');
      if (encargadoId && !(await sql`select 1 from campo.members where business_id=${businessId}
        and user_id=${encargadoId} and role='encargado' and revisar_operaciones`).length) {
        throw new BadRequestException('Selecciona un Encargado autorizado de este negocio.');
      }
      await verificarPlacas(sql, businessId, datos.placas);
      const [updated] = await sql`update campo.trip_requests set datos=${sql.json(datos)},encargado_id=case when ${encargadoId!==undefined} then ${encargadoId ?? null} else encargado_id end,status='pendiente',reason=null,version=version+1
        where id=${requestId} and business_id=${businessId} and requester_id=${user.id}
          and status in ('devuelta','pendiente_correccion') returning id,status`;
      if (!updated) throw new ConflictException('La solicitud no está disponible para correcciones.');
      await audit(sql, businessId, user.id, 'reenvio_solicitud_viaje', { requestId, datos });
      return updated;
    });
  }

  @Post('businesses/:id/trip-requests/:requestId/review')
  @ApiBearerAuth()
  @input(reviewInput)
  async reviewTrip(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('requestId') request: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const requestId = parse(uuid, request);
    const review = parse(reviewInput, body);
    return db.begin(async sql => {
      const {role,permisos}=await access(sql,businessId,user.id,false,true);
      const encargado=role==='encargado' && permisos.revisarOperaciones;
      if (esOperativo(role) && !encargado) throw new ForbiddenException('Tu rol no puede revisar solicitudes de viaje.');
      if (encargado && review.action==='cancelar') throw new ForbiddenException('La cancelación de solicitudes corresponde a Administración.');
      const [current] = await sql`select * from campo.trip_requests
        where business_id=${businessId} and id=${requestId} for update`;
      if (!current || (encargado && current.encargado_id && current.encargado_id!==user.id)) throw new NotFoundException('Solicitud no encontrada.');
      if (current.version !== review.version) throw new ConflictException('La solicitud cambió. Recarga la versión vigente.');
      if (current.status !== 'pendiente') throw new ConflictException('La solicitud ya fue revisada.');
      if (review.action==='tomar') {
        if (!encargado || current.encargado_id) throw new ConflictException('La solicitud ya tiene Encargado o tu rol no puede tomarla.');
        await sql`update campo.trip_requests set encargado_id=${user.id},version=version+1 where id=${requestId}`;
        await audit(sql,businessId,user.id,'asignacion_solicitud_viaje',{requestId,encargado:user.id});
        return { status:current.status };
      }
      if (review.action==='editar') {
        await verificarPlacas(sql,businessId,review.datos.placas);
        await sql`update campo.trip_requests set datos=${sql.json(review.datos)},version=version+1 where id=${requestId}`;
        await audit(sql,businessId,user.id,'edicion_solicitud_viaje',{requestId,previo:current.datos,datos:review.datos});
        return { status:current.status };
      }
      const datos = review.action === 'cancelar' ? current.datos : review.datos ?? current.datos;
      if (review.action !== 'aprobar') {
        const status = review.action === 'devolver' ? 'devuelta' : 'cancelada';
        await sql`update campo.trip_requests set status=${status},reason=${review.reason},
          datos=${sql.json(datos)},version=version+1 where id=${requestId}`;
        await audit(sql, businessId, user.id, review.action === 'devolver' ? 'devolucion_solicitud_viaje' : 'cancelacion_solicitud_viaje', {
          requestId, reason: review.reason, previo: current.datos, datos,
        });
        return { status };
      }
      const [worker] = await sql`select user_id from campo.members where business_id=${businessId}
        and user_id=${current.requester_id} and role in ('encargado','estibador')`;
      if (!worker) throw new ConflictException('La cuenta solicitante ya no está activa como encargado.');
      if (review.asignarme && !encargado) throw new ForbiddenException('Solo un Encargado puede asignarse como responsable.');
      const responsable = review.asignarme ? user.id : current.encargado_id;
      const [vigente] = responsable ? await sql`select user_id from campo.members where business_id=${businessId}
        and user_id=${responsable} and role='encargado' and revisar_operaciones` : [];
      const trip = await crearViaje(sql,businessId,parse(apertura,datos));
      await sql`insert into campo.assignments (business_id,trip_id,user_id)
        select ${businessId},${trip.id},a from unnest(${[...new Set([worker.user_id,...(vigente ? [vigente.user_id] : [])])]}::uuid[]) a`;
      await sql`update campo.trip_requests set status='aprobada',trip_id=${trip.id},datos=${sql.json(datos)},
        encargado_id=${vigente?.user_id ?? null},version=version+1 where id=${requestId}`;
      await audit(sql, businessId, user.id, 'aprobacion_solicitud_viaje', { requestId, tripId: trip.id, previo: current.datos, datos, encargado:vigente?.user_id ?? null });
      return { status: 'aprobada', tripId: trip.id };
    }).catch(conflict);
  }

  @Post('businesses/:id/trips/:tripId/reassignment')
  @ApiBearerAuth()
  @input(reassignmentInput)
  async reassign(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') trip: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const viaje = parse(uuid, trip);
    const { userId, reason } = parse(reassignmentInput, body);
    return db.begin(async sql => {
      await access(sql, negocio, user.id, true, true);
      const [original] = await sql`select apertura,acuerdos,reference,customer,cerrado_en,cancelado_en from campo.trips
        where business_id=${negocio} and id=${viaje} for update`;
      if (!original) throw new NotFoundException('Viaje no encontrado.');
      const [existente] = await sql`select id,status from campo.trip_requests where source_trip_id=${viaje}`;
      if (existente) return existente;
      if (original.cancelado_en) throw new ConflictException('El viaje está cancelado.');
      if (original.cerrado_en) throw new ConflictException('El viaje ya está cerrado.');
      const [bloqueos] = await sql`select
        (exists(select 1 from campo.remisiones_entrega where viaje=${viaje})
          or exists(select 1 from campo.documentos_compra where viaje=${viaje})) remision,
        exists(select 1 from campo.lineas_cobro where viaje=${viaje} and not anulada) cobro,
        exists(select 1 from campo.abonos_chofer where viaje=${viaje}) abono`;
      if (bloqueos.remision || bloqueos.cobro || bloqueos.abono) {
        const causa = bloqueos.remision ? 'una remisión emitida' : bloqueos.cobro ? 'un documento de cobro' : 'un abono al chofer';
        throw new ConflictException('El viaje tiene ' + causa + ' y no se puede reasignar.');
      }
      const [worker] = await sql`select user_id from campo.members where business_id=${negocio}
        and user_id=${userId} and role in ('encargado','estibador')`;
      if (!worker) throw new NotFoundException('Selecciona un encargado activo del negocio.');
      const { accion, ...acuerdos } = original.acuerdos ?? {};
      const datos = { ...acuerdos, ...original.apertura, customer: original.customer, reference: '' };
      const [request] = await sql`insert into campo.trip_requests (business_id,requester_id,datos,status,reason,source_trip_id)
        values (${negocio},${userId},${sql.json(datos)},'pendiente_correccion',${reason},${viaje}) returning id,status`;
      await sql`update campo.trips set reasignado_en=now() where id=${viaje}`;
      await audit(sql, negocio, user.id, 'reasignacion_viaje', { requestId: request.id, tripId: viaje, userId, reason });
      return request;
    }).catch(conflict);
  }

  @Get('businesses/:id/trip-requests/:requestId/source')
  @ApiBearerAuth()
  async requestSource(@Headers('authorization') header: string, @Param('id') id: string, @Param('requestId') request: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const requestId = parse(uuid, request);
    return db.begin(async sql => {
      const { role,permisos } = await access(sql, negocio, user.id);
      const [source] = await sql`select t.id,t.reference from campo.trip_requests r
        join campo.trips t on t.business_id=r.business_id and t.id=r.source_trip_id
        where r.id=${requestId} and r.business_id=${negocio} and (${!esOperativo(role)} or r.requester_id=${user.id}
          or (${role==='encargado' && permisos.revisarOperaciones} and (r.encargado_id=${user.id}
            or (r.encargado_id is null and r.status='pendiente'))))`;
      if (!source) throw new NotFoundException('El viaje de origen no está disponible.');
      const data = await expediente(sql, source.id, false);
      return { reference: source.reference,
        compras: data.compras.map(({ folio, finca, kg }) => ({ folio, finca, kg })),
        ticket: data.ticketFabrica,
        entrega: esOperativo(role) && data.entrega
          ? {folio:data.entrega.folio,fecha:data.entrega.fecha,kg:data.entrega.kg} : data.entrega,
        gastos: esOperativo(role) ? gastosVisibles(data.gastos) : data.gastos,
        ...(!esOperativo(role) && { abonos: data.abonos }),
      };
    });
  }

  @Get('businesses/:id/cancelaciones')
  async consultarCancelaciones(@Headers('authorization') header:string,@Param('id') id:string) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id);
      return sql`select s.id,s.viaje,t.reference,s.estado,s.motivo,s.motivo_resolucion,s.creada_en
        from campo.solicitudes_cancelacion s join campo.trips t on t.id=s.viaje
        where t.business_id=${negocio} and t.cancelado_en is null and
          (${!esOperativo(role)} or s.solicitante=${user.id} or (${role==='encargado'} and exists(
            select 1 from campo.assignments a where a.trip_id=t.id and a.user_id=${user.id})))
        order by s.creada_en desc`;
    });
  }

  @Get('businesses/:id/trips/:tripId/cancelacion')
  async estadoCancelacion(@Headers('authorization') header:string,@Param('id') id:string,@Param('tripId') tripId:string) {
    const user=await actor(header), negocio=parse(uuid,id), viaje=parse(uuid,tripId);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id);
      const actual=await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const [revision]=await sql`select revision_cancelacion from campo.trips where id=${viaje}`;
      const solicita=role==='estibador' && await antecedentesCancelacion(sql,viaje);
      const solicitudes=await sql`select id,estado,motivo,motivo_resolucion from campo.solicitudes_cancelacion
        where viaje=${viaje} and (${role!=='estibador'} or solicitante=${user.id}) order by creada_en desc`;
      const saldos=revision.revision_cancelacion && role!=='estibador' && actual.acuerdos ? await expediente(sql,viaje,false) : null;
      const documentos=saldos ? await sql`select folio,por_pagar from campo.saldos_productor where viaje=${viaje}
        order by folio` : [];
      const saldosRevision=saldos ? { saldoChofer:saldos.resumen.saldo_chofer,
        porPagarChofer:saldos.resumen.por_pagar_chofer,porRecuperarChofer:saldos.resumen.por_recuperar_chofer,
        saldoProducto:saldos.resumen.saldo_producto,
        saldoFlete:saldos.resumen.saldo_flete,remision:saldos.entrega?.folio ?? null,documentos } : null;
      const respaldos=revision.revision_cancelacion==='ajuste_solicitado' && !esOperativo(role)
        ? await respaldosRevision(sql,viaje) : [];
      const historial=revision.revision_cancelacion ? await sql`
        select a.id,a.action accion,a.created_at fecha,a.details->'datos'->>'motivo' motivo,u.email
        from campo.audit a join auth.users u on u.id=a.actor_id
        where a.business_id=${negocio} and a.details->>'viaje'=${viaje} and (not a.privado_super or ${role==='superadministrador'})
          and a.action in ('cancelacion_confirmarSaldos','cancelacion_solicitarAjuste','cancelacion_resolverAjuste') order by a.id desc` : [];
      return { role,solicita,solicitudes,saldosRevision,respaldos,historial,revision:revision.revision_cancelacion,
        abierto:!actual.cerrado_en&&!actual.cancelado_en&&!actual.reasignado_en };
    });
  }

  @Post('businesses/:id/trips/:tripId/cancelacion')
  async gestionarCancelacion(@Headers('authorization') header:string,@Param('id') id:string,
    @Param('tripId') tripId:string,@Body() body:unknown) {
    const user=await actor(header), negocio=parse(uuid,id), viaje=parse(uuid,tripId), datos=parse(gestionCancelacion,body);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id,false,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const resultado=await registrarCancelacion(sql,viaje,role,user.id,datos);
      await audit(sql,negocio,user.id,'cancelacion_'+datos.accion,{viaje,datos,resultado});
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/trips/:tripId/operation')
  @ApiBearerAuth()
  async operation(@Headers('authorization') header: string, @Param('id') id: string, @Param('tripId') trip: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const viaje = parse(uuid, trip);
    return db.begin(async sql => {
      const { role, permisos } = await access(sql, negocio, user.id);
      const actual = await this.verifyTrip(sql, negocio, viaje, user.id, role);
      if (!actual.acuerdos) throw new ConflictException('Completa los datos de apertura del viaje.');
      const result = await expediente(sql, viaje);
      const [asignado] = await sql`select u.email from campo.assignments a
        join auth.users u on u.id=a.user_id where a.trip_id=${viaje}
        order by u.email, a.user_id limit 1`;
      const beneficiario = esOperativo(role) ? user.email ?? '' : asignado?.email ?? '';
      const borradoresGasto = await sql`select id,fecha::text,beneficiario,concepto,tarifa
        from campo.borradores_gasto where viaje=${viaje} and actor=${user.id} order by concepto`;
      const borradoresCierre = esOperativo(role) ? null : await borradoresAlCierre(sql, viaje);
      const [descarteCierre] = !esOperativo(role) && actual.cerrado_en ? await sql`
        select u.email responsable,a.created_at fecha,a.details->>'reason' motivo,
          a.details->'cambios'->'borradoresDescartados' borradores
        from campo.audit a join auth.users u on u.id=a.actor_id
        where a.business_id=${negocio} and a.action='cierre' and a.details->>'tripId'=${viaje}
          and (not a.privado_super or ${role==='superadministrador'})
          and a.details->'cambios'->'borradoresDescartados' <> '[]'::jsonb
        order by a.id desc limit 1` : [];
      const correccionesGasto = esOperativo(role) ? [] : await sql`select c.* from campo.correcciones_gasto c
        join campo.gastos g on g.id=c.gasto where g.viaje=${viaje} order by c.propuesto_en desc`;
      return esOperativo(role) ? {
        beneficiario,
        borradoresGasto,
        resumenGastos: result.resumen.resumen_gastos,
        permisos,
        sugerencias: result.sugerencias,
        gastos: permisos.revisarOperaciones ? result.gastos : gastosVisibles(result.gastos),
        resumen: { folio_viaje: result.resumen.folio_viaje, folio_compra: result.resumen.folio_compra, kg_pendientes: result.resumen.kg_pendientes,
          kg_comprados: result.resumen.kg_comprados, kg_capturados: result.resumen.kg_capturados,
          kg_pendientes_confirmar: result.resumen.kg_pendientes_confirmar, acuerdos: Boolean(result.resumen.acuerdos), cerrado_en: result.resumen.cerrado_en, reasignado_en: result.resumen.reasignado_en, cancelado_en: result.resumen.cancelado_en },
        comprasCanceladas: result.comprasCanceladas,
        compras: result.compras.map(({ id, folio, finca, kg, productor, variedad, peso_confirmado_en, version, tarifa, gastos_aprobados, bruto, tara, descuentos, precio_sugerido, importe_estimado }) =>
          ({ id, folio, finca, kg, productor, variedad, peso_confirmado_en, version, gastos_aprobados, bruto, tara, descuentos,
            ...(permisos.revisarOperaciones && { precio_sugerido, importe_estimado }),
            precio_pendiente: tarifa == null })),
      } : { ...result, beneficiario, borradoresGasto, correccionesGasto, borradoresCierre, descarteCierre, resumenGastos: result.resumen.resumen_gastos };
    });
  }

  @Get('businesses/:id/avisos-gastos')
  async avisosGastos(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    return db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id);
      if (!esOperativo(role)) return [];
      return avisosGastosVigentes(sql, negocio, user.id);
    });
  }

  @Get('businesses/:id/reportes/operacion')
  async informeOperacion(@Headers('authorization') header:string,@Param('id') id:string,@ParamQuery() filtro:unknown) {
    const user=await actor(header),negocio=parse(uuid,id),periodo=parse(periodoReporte,filtro);
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true);
      return reporteNegocio(sql,negocio,periodo);
    });
  }

  @Get('businesses/:id/saldos-operativos')
  async leerExcedentes(@Headers('authorization') header:string,@Param('id') id:string) {
    const user=await actor(header),negocio=parse(uuid,id);
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true);
      return saldosOperativos(sql,negocio);
    });
  }

  @Post('businesses/:id/saldos-operativos')
  async moverExcedente(@Headers('authorization') header:string,@Param('id') id:string,@Body() body:unknown) {
    const user=await actor(header),negocio=parse(uuid,id),datos=parse(moverSaldo,body);
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true,true);
      const resultado=await guardarSaldo(sql,negocio,datos);
      await audit(sql,negocio,user.id,'mover_excedente',{datos,resultado});
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/trips/:tripId/traslados')
  async leerTraslados(@Headers('authorization') header:string,@Param('id') id:string,@Param('tripId') tripId:string) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      return opcionesTraslado(sql,negocio,viaje);
    });
  }

  @Post('businesses/:id/trips/:tripId/traslados')
  async trasladarMovimiento(@Headers('authorization') header:string,@Param('id') id:string,@Param('tripId') tripId:string,@Body() body:unknown) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId);
    const datos=parse(trasladar,{ ...(body as object),origen:viaje });
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true,true);
      const resultado=await guardarTraslado(sql,negocio,datos);
      await audit(sql,negocio,user.id,'trasladar_movimiento',{datos,resultado});
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/catalogo-operativo')
  async leerCatalogo(@Headers('authorization') header:string,@Param('id') id:string) {
    const user=await actor(header),negocio=parse(uuid,id);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id);
      return sql`select id,tipo,nombre,datos,activo from campo.catalogo_operativo
        where negocio=${negocio} and (activo or ${!esOperativo(role)}) order by tipo,nombre`;
    });
  }

  @Post('businesses/:id/catalogo-operativo')
  async guardarCatalogo(@Headers('authorization') header:string,@Param('id') id:string,@Body() body:unknown) {
    const user=await actor(header),negocio=parse(uuid,id);
    const entrada=parse(z.object({ id:uuid.optional(),tipo:z.enum(['productor','finca','chofer','vehiculo']),
      nombre:z.string().trim().min(1).max(100),activo:z.boolean(),
      datos:z.object({ tipoVehiculo:z.string().trim().max(100).optional(),tara:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/).optional(),
        canastos:z.string().regex(/^\d{1,9}$/).optional(),productor:uuid.optional() }) }),body);
    const {tipo,activo,datos}=entrada;
    const nombre=tipo==='vehiculo' ? entrada.nombre.toUpperCase() : entrada.nombre;
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true,true);
      if (datos.productor && (tipo!=='finca' || !(await sql`select 1 from campo.catalogo_operativo
        where negocio=${negocio} and id=${datos.productor} and tipo='productor'`).length)) {
        throw new BadRequestException('Selecciona un productor de este negocio.');
      }
      const [fila]=entrada.id ? await sql`update campo.catalogo_operativo set nombre=${nombre},datos=${sql.json(datos)},activo=${activo}
        where negocio=${negocio} and id=${entrada.id} and tipo=${tipo} returning id`
        : await sql`insert into campo.catalogo_operativo(negocio,tipo,nombre,datos,activo)
          values(${negocio},${tipo},${nombre},${sql.json(datos)},${activo}) returning id`;
      if (!fila) throw new NotFoundException('Ficha no encontrada.');
      await audit(sql,negocio,user.id,'guardar_catalogo',{id:fila.id,tipo,nombre,activo});
      return fila;
    }).catch(conflict);
  }

  @Get('businesses/:id/trips/:tripId/evidencias')
  async leerEvidencias(@Headers('authorization') header:string,@Param('id') id:string,@Param('tripId') tripId:string) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId);
    return db.begin(async sql=>{
      const {role,permisos}=await access(sql,negocio,user.id);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const admin=!esOperativo(role);
      const visibles=admin ? ['compra','planta','gasto','pago_productor','abono','cobro'] : ['compra','gasto'];
      const archivos=await sql`select id,tipo,registro,nombre,mime,creada_en from campo.evidencias_operativas where viaje=${viaje}
        and tipo=any(${visibles}::text[]) order by creada_en desc`;
      const destinos=await sql`select 'compra' tipo,id,folio etiqueta from campo.compras
        where viaje=${viaje} and (${admin} or ${permisos.capturarTickets}) and cancelada_en is null
        union all select 'gasto',id,concepto||' · '||beneficiario from campo.gastos where viaje=${viaje} and (${admin} or ${permisos.capturarGastos})
        union all select 'planta',viaje,folio from campo.tickets_fabrica where viaje=${viaje} and ${admin}
        union all select 'pago_productor',p.id,p.referencia from campo.pagos_productor p
          join campo.documentos_compra d on d.id=p.documento where d.viaje=${viaje} and ${admin}
        union all select 'abono',id,referencia from campo.abonos_chofer where viaje=${viaje} and ${admin}
        union all select 'cobro',m.id,m.referencia from campo.movimientos_cobro m
          where ${admin} and (m.viaje=${viaje} or (m.viaje is null and exists(
            select 1 from campo.lineas_cobro l where l.documento=m.documento and l.viaje=${viaje})))`;
      return { archivos,destinos };
    });
  }

  @Post('businesses/:id/trips/:tripId/evidencias')
  async adjuntarEvidencia(@Headers('authorization') header:string,@Param('id') id:string,
    @Param('tripId') tripId:string,@Body() body:unknown) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId),datos=parse(evidencia,body);
    return db.begin(async sql=>{
      const {role,permisos}=await access(sql,negocio,user.id);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      if (esOperativo(role) && !(datos.tipo==='compra' ? permisos.capturarTickets : datos.tipo==='gasto' && permisos.capturarGastos)) {
        throw new ForbiddenException('Tu rol no puede adjuntar evidencia a este registro.');
      }
      const resultado=await guardarEvidencia(sql,negocio,viaje,user.id,datos);
      await audit(sql,negocio,user.id,'adjuntar_evidencia',{viaje,registro:datos.registro,id:resultado.id});
      return resultado;
    });
  }

  @Get('businesses/:id/trips/:tripId/evidencias/:archivo')
  async descargarEvidencia(@Headers('authorization') header:string,@Param('id') id:string,
    @Param('tripId') tripId:string,@Param('archivo') archivo:string) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId),idArchivo=parse(uuid,archivo);
    const fila=await db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const [dato]=await sql`select archivo,mime from campo.evidencias_operativas where negocio=${negocio} and viaje=${viaje} and id=${idArchivo}
        and (${!esOperativo(role)} or tipo in ('compra','gasto'))`;
      if (!dato) throw new NotFoundException('Evidencia no encontrada.');
      return dato;
    });
    return new StreamableFile(fila.archivo,{type:fila.mime,disposition:'attachment'});
  }

  @Get('businesses/:id/expediente-fiscal')
  async leerFiscal(@Headers('authorization') header:string,@Param('id') id:string) {
    const user=await actor(header),negocio=parse(uuid,id);
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true);
      return expedienteFiscal(sql,negocio);
    });
  }

  @Post('businesses/:id/expediente-fiscal')
  async guardarFiscal(@Headers('authorization') header:string,@Param('id') id:string,@Body() body:unknown) {
    const user=await actor(header),negocio=parse(uuid,id);
    const datos=parse(z.discriminatedUnion('accion',[
      cargarXml.extend({accion:z.literal('cargar')}),vincularXml.extend({accion:z.literal('vincular')}),
    ]),body);
    return db.begin(async sql=>{
      await access(sql,negocio,user.id,true,true);
      const resultado=datos.accion==='cargar' ? await guardarXml(sql,negocio,user.id,datos) : await relacionarXml(sql,negocio,user.id,datos);
      await audit(sql,negocio,user.id,'xml_'+datos.accion,datos.accion==='cargar' ? {nombre:datos.nombre,resultado} : datos);
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/expediente-fiscal/:uuid/xml')
  async descargarFiscal(@Headers('authorization') header:string,@Param('id') id:string,@Param('uuid') uuidFiscal:string) {
    const user=await actor(header),negocio=parse(uuid,id),cfdi=parse(uuid,uuidFiscal);
    const archivo=await db.begin(async sql=>{
      await access(sql,negocio,user.id,true);
      const [fila]=await sql`select archivo from campo.xml_fiscal where negocio=${negocio} and uuid=${cfdi}`;
      if (!fila) throw new NotFoundException('XML no encontrado.');
      return fila.archivo as Buffer;
    });
    return new StreamableFile(archivo,{type:'application/xml',disposition:'attachment'});
  }

  @Get('businesses/:id/facturacion')
  async fichasFacturacion(@Headers('authorization') header: string, @Param('id') id: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    return db.begin(async sql => {
      await access(sql, negocio, user.id, true);
      return sql`select id,tipo,datos,activa,predeterminada from campo.fichas_facturacion
        where negocio=${negocio} order by tipo,predeterminada desc,datos->>'alias'`;
    });
  }

  @Post('businesses/:id/facturacion')
  async guardarFicha(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const datos = parse(fichaFacturacion.safeExtend({ id: uuid.optional() }), body);
    return db.begin(async sql => {
      await access(sql, negocio, user.id, true, true);
      if (datos.predeterminada) await sql`update campo.fichas_facturacion set predeterminada=false where negocio=${negocio} and predeterminada`;
      const [ficha] = datos.id
        ? await sql`update campo.fichas_facturacion set datos=${sql.json(datos.datos)},activa=${datos.activa},predeterminada=${datos.predeterminada}
            where negocio=${negocio} and id=${datos.id} and tipo=${datos.tipo} returning id`
        : await sql`insert into campo.fichas_facturacion(negocio,tipo,datos,activa,predeterminada)
            values(${negocio},${datos.tipo},${sql.json(datos.datos)},${datos.activa},${datos.predeterminada}) returning id`;
      if (!ficha) throw new NotFoundException('Ficha de facturación no encontrada.');
      await audit(sql, negocio, user.id, 'guardarFichaFacturacion', { ficha: ficha.id, tipo: datos.tipo });
      return ficha;
    }).catch(conflict);
  }

  @Get('businesses/:id/trips/:tripId/notas')
  async notasEmitidas(@Headers('authorization') header:string,@Param('id') id:string,@Param('tripId') tripId:string) {
    const user=await actor(header),negocio=parse(uuid,id),viaje=parse(uuid,tripId);
    return db.begin(async sql=>{
      const {role}=await access(sql,negocio,user.id,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      return sql`select 'entrega' tipo,folio id,folio,fecha::text,case when datos_salida is null then 'Histórica' else 'Vigente' end estado,pdf is not null archivo,null::text motivo
        from campo.remisiones_entrega where viaje=${viaje}
        union all select 'entrega',id::text,folio,(documento->>'fecha'),'Reemplazada',pdf is not null,motivo
        from campo.remisiones_entrega_historial where viaje=${viaje}
        union all select 'compra',d.id::text,d.folio,d.fecha::text,
          case when exists(select 1 from campo.documentos_compra n where n.anterior=d.id)
          then 'Reemplazada' else 'Vigente' end,true,d.motivo from campo.documentos_compra d where viaje=${viaje}
        union all select 'flete',d.id::text,d.referencia,d.fecha::text,case when d.reverso is null then 'Vigente' else 'Anulada' end,true,null
        from campo.documentos_cobro d join campo.lineas_cobro l on l.documento=d.id
        where l.viaje=${viaje} and d.concepto='flete' order by fecha desc,tipo,folio`;
    });
  }

  @Get('businesses/:id/cobranza/:documento/nota')
  async notaFlete(@Headers('authorization') header:string,@Param('id') id:string,@Param('documento') documento:string) {
    const user=await actor(header),negocio=parse(uuid,id),doc=parse(uuid,documento);
    const nota=await db.begin(async sql=>{
      await access(sql,negocio,user.id,true);
      const [cabecera]=await sql`select d.referencia,d.cliente,d.fecha::text,d.fecha_envio::text,d.reverso is not null anulada,
        coalesce(s.total,(select sum(importe) from campo.lineas_cobro where documento=d.id)) total,
        s.saldo,s.adelanto_agrupado from campo.documentos_cobro d
        left join campo.saldos_documento_cobro s on s.id=d.id
        where d.negocio=${negocio} and d.id=${doc} and d.concepto='flete'`;
      if (!cabecera) throw new NotFoundException('Nota de flete no encontrada.');
      const lineas=await sql`select t.reference,l.importe from campo.lineas_cobro l join campo.trips t on t.id=l.viaje
        where l.documento=${doc} order by t.created_at,t.id`;
      const dinero=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
      return [
        'ponitero · Remisión de flete','Folio: '+cabecera.referencia,'Cliente: '+cabecera.cliente,
        'Fecha: '+cabecera.fecha,'Fecha de solicitud: '+(cabecera.fecha_envio ?? '—'),'',
        ...lineas.map(l=>l.reference+' · '+dinero.format(Number(l.importe))),'',
        'Importe total: '+dinero.format(Number(cabecera.total)),
        ...(cabecera.anulada ? ['Estado: Anulada'] : [
          'Adelantos y créditos aplicados: '+dinero.format(Number(cabecera.adelanto_agrupado)),
          'Saldo de la solicitud: '+dinero.format(Number(cabecera.saldo)),
        ]),
      ].join('\n');
    });
    return new StreamableFile(Buffer.from(nota),{type:'text/plain; charset=utf-8',disposition:'attachment'});
  }

  @Get('businesses/:id/trips/:tripId/remisiones-compra')
  async consultarCompras(@Headers('authorization') header: string,@Param('id') id: string,@Param('tripId') tripId: string) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    const viaje = parse(uuid,tripId);
    return db.begin(async sql => {
      const { role } = await access(sql,negocio,user.id,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      return documentosCompra(sql,viaje);
    });
  }

  @Post('businesses/:id/trips/:tripId/remisiones-compra')
  async registrarCompraDocumental(@Headers('authorization') header: string,@Param('id') id: string,
    @Param('tripId') tripId: string,@Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    const viaje = parse(uuid,tripId);
    const datos = parse(operacionRemisionCompra,body);
    return db.begin(async sql => {
      const { role } = await access(sql,negocio,user.id,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const resultado = await guardarRemisionCompra(sql,negocio,viaje,user.id,datos);
      if (!('existente' in resultado)) await audit(sql,negocio,user.id,'remisionCompra_' + datos.accion,{ viaje,datos,resultado });
      return resultado;
    }).catch(conflict);
  }

  @Get('businesses/:id/trips/:tripId/remisiones-compra/:documento/pdf')
  async descargarCompra(@Headers('authorization') header: string,@Param('id') id: string,
    @Param('tripId') tripId: string,@Param('documento') documento: string) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    const viaje = parse(uuid,tripId);
    const documentoId = parse(uuid,documento);
    const pdf = await db.begin(async sql => {
      const { role } = await access(sql,negocio,user.id,true);
      await this.verifyTrip(sql,negocio,viaje,user.id,role);
      const [fila] = await sql`select pdf from campo.documentos_compra where id=${documentoId} and viaje=${viaje} and negocio=${negocio}`;
      if (!fila) throw new NotFoundException('PDF de compra no encontrado.');
      return fila.pdf as Buffer;
    });
    return new StreamableFile(pdf,{ type:'application/pdf' });
  }

  @Get('businesses/:id/trips/:tripId/remision')
  async consultarRemision(@Headers('authorization') header: string, @Param('id') id: string, @Param('tripId') tripId: string) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const viaje = parse(uuid, tripId);
    return db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id, true);
      await this.verifyTrip(sql, negocio, viaje, user.id, role);
      const [borrador] = await sql`select datos from campo.borradores_remision where viaje=${viaje}`;
      const [emitida] = await sql`select folio,version,pdf is not null tiene_pdf,datos_salida->'fiscal' fiscal,
          exists(select 1 from campo.lineas_cobro where viaje=${viaje} and concepto='producto' and not anulada) facturada
        from campo.remisiones_entrega where viaje=${viaje}`;
      const historial = await sql`select id,folio,version,reemplazo,motivo,pdf is not null tiene_pdf from campo.remisiones_entrega_historial
        where viaje=${viaje} order by fecha desc`;
      const cargas = await sql`select variedad,sum(kg)::text kg from campo.compras
        where viaje=${viaje} and cancelada_en is null and peso_confirmado_en is not null group by variedad order by variedad`;
      const tickets = await sql`select id,folio,variedad,kg::text from campo.compras
        where viaje=${viaje} and cancelada_en is null and peso_confirmado_en is not null order by folio`;
      return { borrador: borrador?.datos ?? null, emitida: emitida ?? null, historial, cargas, tickets };
    });
  }

  @Post('businesses/:id/trips/:tripId/remision')
  async prepararRemision(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') tripId: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const viaje = parse(uuid, tripId);
    const entrada = parse(z.object({
      accion: z.enum(['guardar','vistaPrevia','emitir','reemplazar']),
      nota: borradorRemision, folioAnterior: z.string().optional(), versionAnterior:z.number().int().positive().optional(), motivo: reasonInput.optional(),
    }), body);
    const resultado = await db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id, true, entrada.accion === 'reemplazar');
      await this.verifyTrip(sql, negocio, viaje, user.id, role);
      const [viajeActual] = await sql`select acuerdos,cerrado_en,reasignado_en,cancelado_en
        from campo.trips where id=${viaje} for update`;
      const [actual] = await sql`select folio,version,fecha::text,kg::text,datos_salida,pdf from campo.remisiones_entrega where viaje=${viaje}`;
      const { accion, nota, folioAnterior, versionAnterior, motivo } = entrada;
      if (accion === 'emitir' && actual?.pdf) return { folio: actual.folio };
      if (viajeActual.cancelado_en || viajeActual.reasignado_en || !viajeActual.acuerdos) {
        throw new ConflictException('El viaje requiere acuerdos vigentes para preparar la remisión.');
      }
      if (accion === 'reemplazar') {
        const [reintento] = await sql`select reemplazo from campo.remisiones_entrega_historial
          where viaje=${viaje} and folio=${folioAnterior ?? null} and actor=${user.id}
          and version=${versionAnterior ?? 1} and motivo=${motivo ?? null} and solicitud=${sql.json(nota)}`;
        if (reintento) return { folio:reintento.reemplazo };
        const [facturado] = await sql`select 1 from campo.lineas_cobro where viaje=${viaje} and concepto='producto' and not anulada`;
        if (facturado) throw new ConflictException('La remisión respalda un CFDI. Registra la corrección en Cobranza.');
        if (!actual?.datos_salida?.fiscal || actual.folio !== folioAnterior || actual.version !== (versionAnterior ?? 1) || !motivo) {
          throw new ConflictException('Recarga la remisión vigente e indica el motivo del reemplazo.');
        }
      } else if (actual && !(accion === 'vistaPrevia' && actual.datos_salida?.fiscal && actual.folio === folioAnterior)) {
        throw new ConflictException('La remisión ya fue emitida. Usa el flujo de reemplazo.');
      } else if (!actual && viajeActual.cerrado_en) {
        throw new ConflictException('El viaje está cerrado.');
      }
      const fichas = await sql`select id,tipo from campo.fichas_facturacion where negocio=${negocio} and activa
        and (id=${nota.emisorId} or id=${nota.clienteId ?? null})`;
      if (!fichas.some(ficha => ficha.id === nota.emisorId && ficha.tipo === 'emisor') ||
        (nota.clienteId && !fichas.some(ficha => ficha.id === nota.clienteId && ficha.tipo === 'cliente'))) {
        throw new BadRequestException('Selecciona fichas activas de este negocio.');
      }
      parse(fichaFacturacion, { tipo:'emisor',datos:nota.emisor,activa:true,predeterminada:false });
      if (accion === 'guardar') {
        if (nota.ticketPrincipal && !(await sql`select 1 from campo.compras where viaje=${viaje}
          and id=${nota.ticketPrincipal} and cancelada_en is null and peso_confirmado_en is not null`).length) {
          throw new BadRequestException('Elige un ticket confirmado del viaje.');
        }
        await sql`insert into campo.borradores_remision(viaje,datos) values(${viaje},${sql.json(nota)})
          on conflict (viaje) do update set datos=excluded.datos`;
        return { guardado: true };
      }
      if (actual && Number(nota.tarifa) !== Number(actual.datos_salida.tarifa)) {
        throw new BadRequestException('El reemplazo conserva el precio y los kilos de la remisión emitida.');
      }
      const carga = actual ? { confirmado:true, kg:actual.kg, importe:actual.datos_salida.importe,
        variedades:actual.datos_salida.variedades, precio:actual.datos_salida.precio, comprobantes:actual.datos_salida.comprobantes } : await cargaRemision(sql, viaje, nota.tarifa);
      if (!carga.confirmado) throw new BadRequestException('Confirma el peso de todos los tickets de origen.');
      const comprobantes = (carga.comprobantes ?? []) as {id:string;folio:string;variedad:string;kg:string}[];
      const principal = comprobantes.find(ticket=>ticket.id===nota.ticketPrincipal);
      if (!actual && !principal) throw new BadRequestException('Elige el Folio de compra principal entre los tickets de la carga.');
      if (actual && nota.ticketPrincipal !== actual.datos_salida.fiscal.ticketPrincipal) {
        throw new BadRequestException('El reemplazo conserva el ticket principal de la remisión emitida.');
      }
      const folio = actual?.folio ?? principal!.folio;
      const pdf = await pdfRemision({ ...nota, folio, partidas:carga.variedades, total:carga.importe, precio:carga.precio, comprobantes });
      if (accion === 'vistaPrevia') return { pdf };
      const salida = { cliente:nota.cliente.razon, producto:nota.concepto, tarifa:nota.tarifa, importe:carga.importe,
        variedades:carga.variedades, placas:nota.placas, chofer:nota.conductor, precio:carga.precio, comprobantes, fiscal:nota };
      if (actual && motivo) {
        await sql`insert into campo.remisiones_entrega_historial(viaje,folio,reemplazo,motivo,actor,documento,pdf,solicitud,version)
          values(${viaje},${actual.folio},${folio},${motivo},${user.id},
          ${sql.json({ fecha:actual.fecha, kg:actual.kg, datos_salida:actual.datos_salida })},${actual.pdf},${sql.json(nota)},${actual.version})`;
        await sql`update campo.remisiones_entrega set version=version+1,folio=${folio},fecha=${nota.fecha},datos_salida=${sql.json(salida)},pdf=${pdf}
          where viaje=${viaje}`;
      } else {
        await sql`insert into campo.remisiones_entrega(viaje,negocio,folio,fecha,kg,datos_salida,pdf)
          values(${viaje},${negocio},${folio},${nota.fecha},${carga.kg},${sql.json(salida)},${pdf})`;
        await sql`insert into campo.tickets_remision_entrega(viaje,ticket,principal)
          select ${viaje},id,id=${principal!.id} from campo.compras
          where viaje=${viaje} and id=any(${comprobantes.map(ticket=>ticket.id)}::uuid[])`;
      }
      await sql`delete from campo.borradores_remision where viaje=${viaje}`;
      await audit(sql, negocio, user.id, accion === 'reemplazar' ? 'reemplazarRemision' : 'emitirRemisionFiscal',
        { viaje, folio, previo: actual?.folio ?? null, motivo: motivo ?? null });
      return { folio };
    }).catch(conflict);
    return resultado.pdf ? new StreamableFile(resultado.pdf, { type:'application/pdf' }) : resultado;
  }

  @Get('businesses/:id/trips/:tripId/remision/:folio/pdf')
  async descargarRemision(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') tripId: string, @Param('folio') folio: string) {
    const user = await actor(header);
    const negocio = parse(uuid,id);
    const viaje = parse(uuid,tripId);
    const pdf = await db.begin(async sql => {
      const { role } = await access(sql, negocio, user.id, true);
      await this.verifyTrip(sql, negocio, viaje, user.id, role);
      const [documento] = await sql`select pdf from campo.remisiones_entrega where viaje=${viaje} and folio=${folio}
        union all select pdf from campo.remisiones_entrega_historial where viaje=${viaje}
          and (id::text=${folio} or (version is null and folio=${folio}))`;
      if (!documento?.pdf) throw new NotFoundException('PDF de la remisión no disponible.');
      return documento.pdf as Buffer;
    });
    return new StreamableFile(pdf,{ type:'application/pdf' });
  }

  @Post('businesses/:id/trips/:tripId/operation')
  @ApiBearerAuth()
  @input(operacion)
  async addOperation(@Headers('authorization') header: string, @Param('id') id: string,
    @Param('tripId') trip: string, @Body() body: unknown) {
    const user = await actor(header);
    const negocio = parse(uuid, id);
    const viaje = parse(uuid, trip);
    const datos = parse(operacion, body);
    return db.begin(async sql => {
      const { role, permisos } = await access(sql, negocio, user.id, false, datos.accion === 'cancelarViaje');
      if (esOperativo(role)) {
        const permitido = datos.accion === 'compra' ? permisos.capturarTickets
          : datos.accion === 'confirmarCompra' || datos.accion === 'aprobarPrecioCompra' || ['resolverGasto','resolverLoteGastos','asignarBeneficiarioGasto'].includes(datos.accion) ? permisos.revisarOperaciones
          : ['gasto','gastos','guardarBorradorGasto','completarBorradorGasto'].includes(datos.accion) ? permisos.capturarGastos
          : ['cancelarCompra','cancelarViaje'].includes(datos.accion);
        if (!permitido) throw new ForbiddenException('No tienes permiso para realizar esta operación.');
        if (datos.accion === 'compra' && (datos.tarifa != null || Number(datos.reserva ?? 0) !== 0)) {
          throw new ForbiddenException('La captura del ticket se guarda para revisión del precio.');
        }
      }
      const actual = await this.verifyTrip(sql, negocio, viaje, user.id, role);
      if (esOperativo(role) && actual.cerrado_en && ['resolverGasto','resolverLoteGastos','asignarBeneficiarioGasto'].includes(datos.accion)) {
        throw new ForbiddenException('La revisión posterior al cierre corresponde a Administración.');
      }
      if (!actual.acuerdos && datos.accion !== 'cancelarViaje') throw new ConflictException('Completa los datos de apertura del viaje.');
      const cambios = await registrarOperacion(sql, viaje, negocio, datos, role, user.id);
      const respuesta = cambios && 'nuevo' in cambios && typeof cambios.nuevo === 'object' &&
        esOperativo(role) && !permisos.revisarOperaciones && datos.accion==='compra'
        ? { nuevo: { id: cambios.nuevo.id, folio: cambios.nuevo.folio } }
        : cambios;
      if (cambios && 'existente' in cambios) return { ok: true, ...respuesta, existente:true };
      await audit(sql, negocio, user.id, datos.accion, {
        tripId: viaje, reason: ('motivo' in datos ? datos.motivo : undefined) ?? '', cambios,
      });
      return { ok: true, ...respuesta };
    }).catch(conflict);
  }

  private async verifyTrip(sql: Query, negocio: string, viaje: string, userId: string, role: string) {
    const [row] = await sql`select t.apertura,t.acuerdos,t.cerrado_en,t.reasignado_en,t.cancelado_en from campo.trips t where t.business_id=${negocio} and t.id=${viaje}
      and (${!esOperativo(role)} or exists(select 1 from campo.assignments a
      where a.trip_id=t.id and a.user_id=${userId}))`;
    if (!row) throw new NotFoundException('Viaje no encontrado.');
    return row;
  }

  @Post('businesses/:id/trips/:tripId/assignments')
  @ApiBearerAuth()
  @input(assignmentInput)
  async assign(@Headers('authorization') header: string, @Param('id') id: string, @Param('tripId') trip: string, @Body() body: unknown) {
    const user = await actor(header);
    const businessId = parse(uuid, id);
    const tripId = parse(uuid, trip);
    const { userId } = parse(assignmentInput, body);
    return db.begin(async sql => {
      await access(sql, businessId, user.id, true);
      const [created] = await sql`insert into campo.assignments (business_id,trip_id,user_id)
        select t.business_id,t.id,m.user_id from campo.trips t
        join campo.members m on m.business_id=t.business_id and m.user_id=${userId} and m.role in ('encargado','estibador')
        where t.business_id=${businessId} and t.id=${tripId} and t.reasignado_en is null and t.cancelado_en is null returning user_id`;
      if (!created) throw new NotFoundException('El viaje y el encargado deben pertenecer al negocio.');
      await audit(sql, businessId, user.id, 'asignacion_viaje', { tripId,userId });
      return { ok: true };
    }).catch(conflict);
  }
}

@Module({ controllers: [CampoController] })
class CampoModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(CampoModule);
  app.useBodyParser('json',{limit:'6mb'});
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',') });
  app.enableShutdownHooks();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app,
    new DocumentBuilder().setTitle('ponitero').setVersion('0.1').addBearerAuth().build()));
  await app.listen(Number(process.env.PORT ?? 3001), '127.0.0.1');
}
void bootstrap();
