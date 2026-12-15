import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';
import { verificarPagosSuspendidos } from './cancelaciones';

type Sql = postgres.TransactionSql;
const tablas = {
  movimiento:'movimientos_cobro', fondo:'fondos_cliente', credito:'creditos_cliente',
  excedente:'excedentes_productor', documento:'documentos_cobro', ajuste:'ajustes_cobranza',
} as const;

export const reversionCobranza = z.object({
  accion:z.literal('revertir'),
  tipo:z.enum(['movimiento','fondo','credito','excedente','documento','ajuste']),
  id:z.uuid(), simular:z.boolean().optional(), fecha:z.iso.date(), motivo:z.string().trim().min(1).max(200),
  referencia:z.string().trim().min(1).max(200).optional(),
});

export async function historialReversiones(sql:Sql, negocio:string) {
  return sql`select historial.*,
    case when reverso is null then null else coalesce(
      (select u.email from auth.users u where u.id::text=historial.reverso->>'actor'
        and not exists(select 1 from campo.platform_admins p where p.user_id=u.id)),
      'Superadministración') end responsable
    from (
    select 'movimiento' tipo,m.id,m.fecha,m.referencia,m.importe::text,m.reverso,
      case when m.documento is null then 'Devolución de adelanto' else 'Aplicación de fondo' end concepto,
      f.cliente origen,coalesce(v.reference,d.referencia) destino
    from campo.movimientos_cobro m join campo.fondos_cliente f on f.id=m.fondo
      left join campo.documentos_cobro d on d.id=m.documento left join campo.trips v on v.id=m.viaje
    where m.negocio=${negocio}
    union all select 'fondo',id,fecha,referencia,importe::text,reverso,
      case when tipo='deposito' then 'Depósito' else 'Adelanto' end,cliente,null
    from campo.fondos_cliente where negocio=${negocio}
    union all select 'credito',c.id,c.fecha,c.referencia,c.importe::text,c.reverso,
      case when c.destino is null then 'Devolución de saldo a favor' else 'Aplicación de saldo a favor' end,
      o.referencia,d.referencia from campo.creditos_cliente c join campo.documentos_cobro o on o.id=c.origen
      left join campo.documentos_cobro d on d.id=c.destino where o.negocio=${negocio}
    union all select 'excedente',e.id,e.fecha,e.referencia,e.importe::text,e.reverso,
      case when e.destino is null then 'Devolución de excedente' else 'Aplicación de excedente' end,
      o.folio,d.folio from campo.excedentes_productor e join campo.documentos_compra o on o.id=e.origen
      left join campo.documentos_compra d on d.id=e.destino where o.negocio=${negocio}
    union all select 'documento',d.id,d.fecha,d.referencia,(select sum(importe)::text from campo.lineas_cobro where documento=d.id),d.reverso,
      case when d.concepto='producto' then 'Factura de piña' else 'Remisión de flete' end,d.cliente,null
    from campo.documentos_cobro d where d.negocio=${negocio}
    union all select 'ajuste',a.id,a.fecha,coalesce(a.referencia,d.referencia),null,a.reverso,
      replace(a.tipo,'_',' '),d.referencia,null
    from campo.ajustes_cobranza a join campo.documentos_cobro d on d.id=a.documento where d.negocio=${negocio}
  ) historial order by fecha desc,tipo,referencia,id`;
}

async function saldosParaPrevisualizar(sql:Sql, negocio:string) {
  return sql`select 'ingreso:'||id clave,'Disponible · '||referencia concepto,saldo::text saldo from campo.saldos_fondo_cliente where negocio=${negocio}
    union all select 'documento:'||id,'Documento · '||referencia,saldo::text from campo.saldos_documento_cobro where negocio=${negocio}
    union all select 'viaje:'||l.documento||':'||l.viaje,'Viaje · '||t.reference,l.saldo::text
      from campo.saldos_linea_cobro l join campo.trips t on t.id=l.viaje where l.negocio=${negocio}
    union all select 'pago:'||id,'Por pagar · '||folio,por_pagar::text from campo.saldos_productor where negocio=${negocio}
    union all select 'excedente:'||id,'Por recuperar · '||folio,por_recuperar::text from campo.saldos_productor where negocio=${negocio}`;
}

export async function previsualizarReversion(sql:Sql, negocio:string, actor:string, datos:z.infer<typeof reversionCobranza>) {
  const antes = await saldosParaPrevisualizar(sql,negocio);
  const revertir = new Error('Fin de la previsualización');
  let despues: (typeof antes)[number][] = [];
  try {
    await sql.savepoint(async simulacion=>{
      await revertirEnCobranza(simulacion,negocio,actor,datos);
      despues = await saldosParaPrevisualizar(simulacion,negocio);
      throw revertir;
    });
  } catch (error) {
    if (error!==revertir) throw error;
  }
  const siguientes = new Map(despues.map(f=>[f.clave,f.saldo]));
  return { saldos:antes.flatMap(f=>{
    const saldo = siguientes.get(f.clave) ?? null;
    return saldo===f.saldo ? [] : [{clave:f.clave,concepto:f.concepto,antes:f.saldo,despues:saldo}];
  }) };
}

export async function revertirEnCobranza(sql:Sql, negocio:string, actor:string, datos:z.infer<typeof reversionCobranza>) {
  const { tipo,id,fecha,motivo,referencia }=datos;
  const tabla=sql('campo.'+tablas[tipo]);
  // El controlador mantiene el bloqueo del negocio hasta que terminen el recálculo y la auditoría.
  const [registro]=await sql`select r.* from ${tabla} r
    where r.id=${id} and ${tipo==='credito' || tipo==='ajuste'
      ? sql`exists(select 1 from campo.documentos_cobro d where d.id=${tipo==='credito' ? sql`r.origen` : sql`r.documento`} and d.negocio=${negocio})`
      : tipo==='excedente'
        ? sql`exists(select 1 from campo.documentos_compra d where d.id=r.origen and d.negocio=${negocio})`
        : sql`r.negocio=${negocio}`} for update`;
  if (!registro) throw new NotFoundException('Movimiento de cobranza no encontrado.');
  if (registro.reverso) throw new ConflictException({
    codigo:'movimiento_ya_revertido',
    message:'El movimiento ya fue revertido o anulado.',
  });
  const [calendario]=await sql`select ${fecha}::date>=${registro.fecha}::date valida`;
  if (!calendario.valida) throw new BadRequestException('La fecha debe ser igual o posterior a la del movimiento.');
  if ((tipo==='documento' || ((tipo==='movimiento' || tipo==='credito' || tipo==='excedente') &&
      !(registro.documento || registro.destino)) || (tipo==='ajuste' && registro.tipo!=='aclaracion')) && !referencia) {
    throw new BadRequestException('Indica la referencia del respaldo de esta operación.');
  }

  const documentos = [tipo==='documento' ? id : registro.documento, ...(tipo==='credito' ? [registro.origen,registro.destino] : [])]
    .filter((valor): valor is string=>Boolean(valor));
  const afectados = tipo==='excedente'
    ? await sql`select viaje from campo.documentos_compra where id=any(${[registro.origen,registro.destino].filter(Boolean)}::uuid[])`
    : await sql`select viaje from campo.lineas_cobro where not anulada and documento=any(${documentos}::uuid[])`;
  await verificarPagosSuspendidos(sql,afectados.map(f=>f.viaje));

  if (tipo==='fondo') {
    const dependencias=await sql`select referencia,importe from campo.movimientos_cobro where fondo=${id} and reverso is null`;
    if (dependencias.length) throw new ConflictException('Revierte primero: '+dependencias.map(m=>m.referencia+' ($'+m.importe+')').join(', '));
  }
  if (tipo==='documento') {
    const dependencias=await sql`select referencia from campo.movimientos_cobro where documento=${id} and reverso is null
      union all select referencia from campo.creditos_cliente where (origen=${id} or destino=${id}) and reverso is null
      union all select coalesce(referencia,tipo) from campo.ajustes_cobranza where documento=${id} and reverso is null`;
    if (dependencias.length) throw new ConflictException('Resuelve primero los movimientos y ajustes vigentes: '+dependencias.map(d=>d.referencia).join(', '));
    await sql`update campo.lineas_cobro set anulada=true where documento=${id}`;
  }
  if (tipo==='ajuste' && registro.tipo!=='aclaracion') {
    const [ultimo]=await sql`select id from campo.ajustes_cobranza
      where documento=${registro.documento} and tipo<>'aclaracion' and reverso is null
      order by registrado_en desc,id desc limit 1`;
    if (ultimo?.id!==id) throw new ConflictException('Revierte primero el ajuste de importes más reciente.');
    for (const linea of registro.datos.anteriores as {viaje:string;importe:string;retencion:string}[]) {
      await sql`update campo.lineas_cobro set importe=${linea.importe},retencion=${linea.retencion}
        where documento=${registro.documento} and viaje=${linea.viaje} and not anulada`;
    }
  }
  const reverso={actor,fecha,motivo,referencia:referencia ?? null};
  await sql`update ${tabla} set reverso=${sql.json(reverso)} where id=${id}`;
  const creditosSinRespaldo=await sql`select c.referencia,c.importe from campo.creditos_cliente c
    join campo.saldos_documento_cobro d on d.id=c.origen
    where c.reverso is null and d.id=any(${documentos}::uuid[]) and d.saldo>0`;
  if (creditosSinRespaldo.length) throw new ConflictException('Revierte primero los créditos dependientes: '+
    creditosSinRespaldo.map(c=>c.referencia+' ($'+c.importe+')').join(', '));
  if (tipo==='excedente' && registro.destino) {
    const [saldo]=await sql`select por_pagar,viaje,productor,ticket from campo.saldos_productor
      where id=${registro.destino} or (viaje,productor)=(select viaje,productor from campo.documentos_compra where id=${registro.destino})
        and ticket is not distinct from (select ticket from campo.documentos_compra where id=${registro.destino})`;
    if (Number(saldo?.por_pagar)>0) {
      const dependencias=await sql`select e.referencia,e.importe from campo.excedentes_productor e
        join campo.documentos_compra d on d.id=e.origen
        where d.viaje=${saldo.viaje} and d.productor=${saldo.productor} and d.ticket is not distinct from ${saldo.ticket}::uuid
          and e.reverso is null`;
      if (dependencias.length) throw new ConflictException('Revierte primero los excedentes dependientes: '+
        dependencias.map(e=>e.referencia+' ($'+e.importe+')').join(', '));
    }
  }
  return {id,tipo,reverso};
}
