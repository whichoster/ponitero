import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';

type Sql = postgres.TransactionSql;
const motivo = z.string().trim().min(3).max(300);
export const gestionCancelacion = z.discriminatedUnion('accion',[
  z.object({ accion:z.literal('solicitar'),motivo }),
  z.object({ accion:z.literal('aprobar'),solicitud:z.uuid(),motivo }),
  z.object({ accion:z.literal('rechazar'),solicitud:z.uuid(),motivo }),
  z.object({ accion:z.literal('confirmarSaldos'),motivo }),
  z.object({ accion:z.literal('solicitarAjuste'),motivo }),
  z.object({ accion:z.literal('resolverAjuste'),motivo,respaldo:z.uuid() }),
]);

export async function antecedentesCancelacion(sql: Sql, viaje: string) {
  const [estado] = await sql`select
    exists(select 1 from campo.remisiones_entrega where viaje=${viaje}) or
      exists(select 1 from campo.documentos_compra where viaje=${viaje}) remision,
    exists(select 1 from campo.gastos where viaje=${viaje} and estado<>'pendiente') revision,
    exists(select 1 from campo.abonos_chofer where viaje=${viaje}) abono,
    exists(select 1 from campo.lineas_cobro where viaje=${viaje} and not anulada) cobro`;
  return Boolean(estado.remision || estado.revision || estado.abono || estado.cobro);
}

export async function cancelarViaje(sql: Sql, viaje: string, rol: string, actor: string, motivo: string, solicitud?: string) {
  const tieneMovimientos = await antecedentesCancelacion(sql,viaje);
  if (rol === 'estibador' && tieneMovimientos) throw new ForbiddenException('Solicita la cancelación para que se revise.');
  await sql`update campo.trips set cancelado_en=now(),revision_cancelacion=${tieneMovimientos ? 'pendiente' : null} where id=${viaje}`;
  await sql`update campo.solicitudes_cancelacion set estado=${solicitud ? 'aprobada' : 'cancelacion_directa'},
    revisor=${actor},resuelta_en=now(),motivo_resolucion=${motivo}
    where viaje=${viaje} and estado='pendiente'`;
  return { viaje,revisionPendiente:tieneMovimientos };
}

export async function respaldosRevision(sql:Sql,viaje:string) {
  return sql`select a.id,'Ajuste de factura · '||coalesce(a.referencia,a.motivo) etiqueta
    from campo.ajustes_cobranza a join campo.lineas_cobro l on l.documento=a.documento
    where l.viaje=${viaje} and a.tipo<>'aclaracion' and a.reverso is null
    union all select e.id,'Evidencia · '||e.nombre from campo.evidencias_operativas e where e.viaje=${viaje}
    union all select t.id,'Traslado · '||t.referencia from campo.traslados_viaje t where t.origen=${viaje}
    union all select d.id,'Remisión · '||d.folio from campo.documentos_compra d where d.viaje=${viaje} and d.version>1`;
}

export async function registrarCancelacion(sql: Sql, viaje: string, rol: string, actor: string,
  datos: z.infer<typeof gestionCancelacion>) {
  const [actual] = await sql`select cancelado_en,cerrado_en,reasignado_en,revision_cancelacion
    from campo.trips where id=${viaje} for update`;
  if (datos.accion !== 'solicitar' && rol === 'estibador') {
    throw new ForbiddenException('El Estibador puede solicitar la cancelación.');
  }
  if (datos.accion === 'solicitar' || datos.accion === 'aprobar' || datos.accion === 'rechazar') {
    if (actual.cancelado_en || actual.cerrado_en || actual.reasignado_en) throw new ConflictException('El viaje ya no está abierto.');
    if (datos.accion === 'solicitar') {
      if (rol !== 'estibador') throw new ForbiddenException('Usa la cancelación directa.');
      if (!await antecedentesCancelacion(sql,viaje)) throw new BadRequestException('El viaje permite la cancelación directa.');
      const [pendiente] = await sql`select 1 from campo.solicitudes_cancelacion where viaje=${viaje} and estado='pendiente'`;
      if (pendiente) throw new ConflictException('Ya existe una solicitud pendiente.');
      const [anterior] = await sql`select motivo from campo.solicitudes_cancelacion where viaje=${viaje}
        and solicitante=${actor} and estado='rechazada' order by resuelta_en desc limit 1`;
      if (anterior?.motivo === datos.motivo) throw new BadRequestException('Indica un motivo nuevo para volver a solicitar la cancelación.');
      const [fila] = await sql`insert into campo.solicitudes_cancelacion(viaje,solicitante,motivo)
        values(${viaje},${actor},${datos.motivo}) returning id`;
      return fila;
    }
    const [pendiente] = await sql`select 1 from campo.solicitudes_cancelacion
      where viaje=${viaje} and id=${datos.solicitud} and estado='pendiente'`;
    if (!pendiente) throw new ConflictException('La solicitud ya cambió. Recarga el expediente.');
    if (datos.accion === 'aprobar') return cancelarViaje(sql,viaje,rol,actor,datos.motivo,datos.solicitud);
    await sql`update campo.solicitudes_cancelacion set estado='rechazada',revisor=${actor},
      resuelta_en=now(),motivo_resolucion=${datos.motivo} where id=${datos.solicitud}`;
    return { estado:'rechazada' };
  }
  if (!actual.cancelado_en || !['pendiente','ajuste_solicitado'].includes(actual.revision_cancelacion)) {
    throw new ConflictException('El viaje no tiene una revisión financiera pendiente.');
  }
  if (datos.accion === 'resolverAjuste' && rol === 'encargado') throw new ForbiddenException('El ajuste corresponde a Administración.');
  if ((datos.accion === 'resolverAjuste') !== (actual.revision_cancelacion === 'ajuste_solicitado')) {
    throw new ConflictException('Recarga la revisión y completa el ajuste solicitado.');
  }
  if (datos.accion === 'resolverAjuste' && !(await respaldosRevision(sql,viaje)).some(f=>f.id===datos.respaldo)) {
    throw new BadRequestException('Selecciona un ajuste, traslado o evidencia vinculada a este viaje.');
  }
  const estado = datos.accion === 'solicitarAjuste' ? 'ajuste_solicitado' : 'resuelta';
  await sql`update campo.trips set revision_cancelacion=${estado} where id=${viaje}`;
  return { estado };
}

export async function verificarPagosSuspendidos(sql: Sql, viajes: string[]) {
  const [bloqueado] = await sql`select 1 from campo.trips where id=any(${viajes}::uuid[])
    and revision_cancelacion in ('pendiente','ajuste_solicitado') limit 1`;
  if (bloqueado) throw new ConflictException('El viaje cancelado tiene una revisión financiera pendiente.');
}
