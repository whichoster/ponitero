import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';
import { verificarPagosSuspendidos } from './cancelaciones';

type Sql = postgres.TransactionSql;
const importe = z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine(v=>Number(v)>0);
const base = { fecha:z.iso.date(),referencia:z.string().trim().min(1).max(200),importe };
export const moverSaldo = z.object({ ...base,tipo:z.enum(['productor','cliente']),origen:z.uuid(),
  destino:z.uuid().optional(),viaje:z.uuid().optional() });
export const trasladar = z.object({ ...base,tipo:z.enum(['gasto','abono']),movimiento:z.uuid(),origen:z.uuid(),destino:z.uuid() });

export async function saldosOperativos(sql:Sql,negocio:string) {
  const compras=await sql`select d.id,d.folio,d.productor,d.viaje,d.por_pagar,d.por_recuperar
    from campo.saldos_productor d where d.negocio=${negocio} order by d.folio`;
  const cobros=await sql`select d.id,d.referencia,d.cliente,d.concepto,d.saldo,
    coalesce((select jsonb_agg(jsonb_build_object('viaje',l.viaje,'folio',t.reference,'saldo',l.saldo::text))
      from campo.saldos_linea_cobro l join campo.trips t on t.id=l.viaje where l.documento=d.id),'[]') viajes
    from campo.saldos_documento_cobro d where d.negocio=${negocio} order by d.referencia`;
  const movimientos=await sql`select e.id,'productor' tipo,o.folio origen,d.folio destino,e.fecha::text,e.importe,e.referencia
    from campo.excedentes_productor e join campo.documentos_compra o on o.id=e.origen
    left join campo.documentos_compra d on d.id=e.destino where o.negocio=${negocio} and e.reverso is null
    union all select c.id,'cliente',o.referencia,d.referencia,c.fecha::text,c.importe,c.referencia
    from campo.creditos_cliente c join campo.documentos_cobro o on o.id=c.origen
    left join campo.documentos_cobro d on d.id=c.destino where o.negocio=${negocio} and c.reverso is null order by fecha desc`;
  return { compras,cobros,movimientos };
}

export async function guardarSaldo(sql:Sql,negocio:string,datos:z.infer<typeof moverSaldo>) {
  const {origen,destino,viaje,fecha,referencia,importe}=datos;
  if (origen===destino || (!destino && viaje)) throw new BadRequestException('Selecciona un destino distinto o registra una devolución.');
  if (datos.tipo==='productor') {
    const [fuente]=await sql`select productor,viaje,fecha::text,por_recuperar>=${importe}::numeric suficiente
      from campo.saldos_productor where id=${origen} and negocio=${negocio}`;
    if (!fuente) throw new NotFoundException('Remisión de origen no disponible.');
    if (!fuente.suficiente || fecha<fuente.fecha) throw new ConflictException('Verifica la fecha y el excedente disponible.');
    const [meta]= destino ? await sql`select viaje,fecha::text,por_pagar>=${importe}::numeric suficiente
      from campo.saldos_productor where id=${destino} and negocio=${negocio} and productor=${fuente.productor}` : [];
    if (destino && (!meta?.suficiente || fecha<meta.fecha)) throw new ConflictException('Verifica el productor, la fecha y el saldo del destino.');
    await verificarPagosSuspendidos(sql,[fuente.viaje,...(meta ? [meta.viaje] : [])]);
    const [movimiento]=await sql`insert into campo.excedentes_productor(origen,destino,fecha,importe,referencia)
      values(${origen},${destino ?? null},${fecha},${importe},${referencia}) returning id`;
    return movimiento;
  }
  const [fuente]=await sql`select cliente,fecha::text,saldo<=-${importe}::numeric suficiente
    from campo.saldos_documento_cobro where negocio=${negocio} and id=${origen} and concepto='producto'`;
  if (!fuente) throw new NotFoundException('Factura de origen no disponible.');
  if (!fuente.suficiente || fecha<fuente.fecha) throw new ConflictException('Verifica la fecha y el saldo a favor disponible.');
  if (destino) {
    const [meta]=await sql`select d.fecha::text,d.concepto,d.saldo>=${importe}::numeric suficiente,
      exists(select 1 from campo.saldos_linea_cobro where documento=d.id and viaje=${viaje ?? null} and saldo>=${importe}::numeric) linea
      from campo.saldos_documento_cobro d where d.negocio=${negocio} and d.id=${destino} and d.cliente=${fuente.cliente}`;
    if (!meta?.suficiente || fecha<meta.fecha || (meta.concepto==='producto' ? !meta.linea : Boolean(viaje))) {
      throw new ConflictException('Verifica el cliente, el saldo, el viaje de destino y la fecha.');
    }
  }
  const afectados=await sql`select viaje from campo.lineas_cobro where documento=${origen}
    or (documento=${destino ?? null} and (${viaje ?? null}::uuid is null or viaje=${viaje ?? null}))`;
  await verificarPagosSuspendidos(sql,afectados.map(f=>f.viaje));
  const [movimiento]=await sql`insert into campo.creditos_cliente(origen,destino,viaje,fecha,importe,referencia)
    values(${origen},${destino ?? null},${viaje ?? null},${fecha},${importe},${referencia}) returning id`;
  return movimiento;
}

export async function opcionesTraslado(sql:Sql,negocio:string,viaje:string) {
  const movimientos=await sql`select g.id,'gasto' tipo,g.concepto etiqueta,g.fecha::text,
    g.importe-coalesce((select sum(t.importe) from campo.traslados_viaje t where t.gasto=g.id),0) disponible
    from campo.gastos g where viaje=${viaje} and estado='aprobado'
    union all select a.id,'abono',a.referencia,a.fecha::text,
    a.importe-coalesce((select sum(t.importe) from campo.traslados_viaje t where t.abono=a.id),0)
    from campo.abonos_chofer a where viaje=${viaje}`;
  const destinos=await sql`select id,reference from campo.trips where business_id=${negocio} and id<>${viaje}
    and cancelado_en is null and reasignado_en is null and cerrado_en is null order by created_at desc`;
  const historial=await sql`select x.id,o.reference origen,d.reference destino,x.fecha::text,x.importe,x.referencia
    from campo.traslados_viaje x join campo.trips o on o.id=x.origen join campo.trips d on d.id=x.destino
    where x.negocio=${negocio} and (x.origen=${viaje} or x.destino=${viaje}) order by x.fecha desc`;
  return { movimientos,destinos,historial };
}

export async function guardarTraslado(sql:Sql,negocio:string,datos:z.infer<typeof trasladar>) {
  const [estado]=await sql`select o.cancelado_en is not null cancelado,
    d.cancelado_en is null and d.reasignado_en is null and d.cerrado_en is null abierto,
    lower(trim(coalesce(o.apertura->>'chofer',o.acuerdos->>'chofer'))) =
      lower(trim(coalesce(d.apertura->>'chofer',d.acuerdos->>'chofer'))) mismo_chofer
    from campo.trips o join campo.trips d on d.business_id=o.business_id
    where o.business_id=${negocio} and o.id=${datos.origen} and d.id=${datos.destino}`;
  if (!estado?.cancelado || !estado.abierto || (datos.tipo==='abono' && !estado.mismo_chofer)) {
    throw new BadRequestException('Selecciona un origen cancelado y un destino abierto. Para adelantos, ambos viajes deben tener el mismo chofer.');
  }
  const {movimientos}=await opcionesTraslado(sql,negocio,datos.origen);
  const original=movimientos.find(m=>m.id===datos.movimiento && m.tipo===datos.tipo);
  if (!original || datos.fecha<original.fecha) throw new BadRequestException('Verifica el movimiento y la fecha del traslado.');
  const [nuevo]=await sql`insert into campo.traslados_viaje(negocio,origen,destino,gasto,abono,importe,fecha,referencia)
    select ${negocio},${datos.origen},${datos.destino},${datos.tipo==='gasto' ? datos.movimiento : null},
      ${datos.tipo==='abono' ? datos.movimiento : null},${datos.importe},${datos.fecha},${datos.referencia}
    where ${datos.importe}::numeric<=${original.disponible}::numeric returning id`;
  if (!nuevo) throw new ConflictException('El traslado supera el importe disponible.');
  return nuevo;
}
