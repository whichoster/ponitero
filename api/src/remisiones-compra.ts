import { ConflictException, NotFoundException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';
import { pdfRemision } from './facturacion';

type Sql = postgres.TransactionSql;
const texto = z.string().trim().min(1).max(300);
export const operacionRemisionCompra = z.discriminatedUnion('accion', [
  z.object({ accion:z.literal('emitir'), productor:texto, ticket:z.uuid(), fecha:z.iso.date() }),
  z.object({ accion:z.literal('reemplazar'), productor:texto, anterior:z.uuid(), fecha:z.iso.date(), motivo:texto }),
  z.object({ accion:z.literal('pagar'), productor:texto, documento:z.uuid(), fecha:z.iso.date(), referencia:texto,
    comprobante:texto.optional(), importe:z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).refine(valor => Number(valor)>0) }),
]);

export async function documentosCompra(sql: Sql, viaje: string) {
  return sql`
    select d.id,d.ticket,d.productor,d.folio,d.fecha::text,d.version,d.motivo,d.total,d.datos,
      not exists(select 1 from campo.documentos_compra s where s.anterior=d.id) vigente,
      p.pagado,coalesce(s.reconocido,p.pagado) reconocido,
      coalesce(s.por_pagar,greatest(d.total-p.pagado,0)) por_pagar,
      coalesce(s.por_recuperar,greatest(p.pagado-d.total,0)) por_recuperar,p.pagos
    from campo.documentos_compra d left join campo.saldos_productor s on s.id=d.id
    cross join lateral (
      select coalesce(sum(p.importe),0) pagado,coalesce(jsonb_agg(jsonb_build_object(
        'id',p.id,'fecha',p.fecha,'importe',p.importe::text,'referencia',p.referencia,'comprobante',p.comprobante,'folio',o.folio
      ) order by p.fecha,p.registrado_en),'[]') pagos
      from campo.pagos_productor p join campo.documentos_compra o on o.id=p.documento
      where o.viaje=d.viaje and o.productor=d.productor and o.ticket is not distinct from d.ticket and o.version<=d.version
    ) p where d.viaje=${viaje} order by d.productor,d.version desc`;
}

export async function guardarRemisionCompra(sql: Sql, negocio: string, viaje: string, actor: string,
  datos: z.infer<typeof operacionRemisionCompra>) {
  const [expediente] = await sql`select reference,cerrado_en,reasignado_en,cancelado_en,revision_cancelacion,consecutivo_compra
    from campo.trips where id=${viaje} and business_id=${negocio} for update`;
  if (!expediente) throw new NotFoundException('Viaje no encontrado.');
  const origen = datos.accion==='emitir' ? null : (await sql`select ticket from campo.documentos_compra
    where viaje=${viaje} and productor=${datos.productor}
      and id=${datos.accion==='pagar' ? datos.documento : datos.anterior}`)[0];
  if (datos.accion!=='emitir' && !origen) throw new NotFoundException('Remisión de compra no encontrada.');
  const ticket = datos.accion==='emitir' ? datos.ticket : origen?.ticket ?? null;
  const [vigente] = await sql`select id,folio,total,version,fecha::text,datos from campo.documentos_compra
    where viaje=${viaje} and productor=${datos.productor} and ticket is not distinct from ${ticket}::uuid
    order by version desc limit 1`;
  if (expediente.reasignado_en || (expediente.cancelado_en && !(datos.accion === 'pagar' && expediente.revision_cancelacion === 'resuelta'))) throw new ConflictException('El expediente es de solo lectura.');

  if (datos.accion === 'pagar') {
    const [existente] = await sql`select id from campo.pagos_productor where documento=${datos.documento}
      and referencia=${datos.referencia} and fecha=${datos.fecha} and importe=${datos.importe}
      and comprobante is not distinct from ${datos.comprobante ?? null}
      and exists(select 1 from campo.documentos_compra where id=${datos.documento}
        and viaje=${viaje} and productor=${datos.productor})`;
    if (existente) return { id:existente.id, existente:true };
    if (!vigente || vigente.id !== datos.documento) throw new ConflictException('Recarga la remisión de compra vigente.');
    if (datos.fecha < vigente.fecha) throw new ConflictException('La fecha del pago es anterior a la emisión.');
    const [pago] = await sql`insert into campo.pagos_productor(documento,fecha,referencia,comprobante,importe,actor)
      select ${vigente.id},${datos.fecha},${datos.referencia},${datos.comprobante ?? null},${datos.importe},${actor}
      where ${datos.importe}::numeric <= (select por_pagar from campo.saldos_productor where id=${vigente.id})
      returning id`;
    if (!pago) throw new ConflictException('El pago supera el saldo de la remisión.');
    return pago;
  }

  if (datos.accion === 'reemplazar') {
    const [existente] = await sql`select id,folio from campo.documentos_compra where viaje=${viaje}
      and productor=${datos.productor} and anterior=${datos.anterior}
      and fecha=${datos.fecha} and motivo=${datos.motivo} and actor=${actor}`;
    if (existente) return { ...existente, existente:true };
    if (!vigente || vigente.id !== datos.anterior) throw new ConflictException('Recarga la remisión de compra vigente.');
    if (datos.fecha < vigente.fecha) throw new ConflictException('La fecha del reemplazo es anterior a la emisión.');
  } else if (vigente) {
    return { id:vigente.id,folio:vigente.folio,existente:true };
  }

  const [carga] = await sql`select bool_and(peso_confirmado_en is not null and tarifa is not null) completa,
    min(folio) folio,sum(importe)::text total, jsonb_agg(jsonb_build_object('id',id,'folio',folio,'finca',finca,
      'variedad',variedad,'kg',kg::text,'tarifa',tarifa::text,'importe',importe::text) order by folio) tickets
    from campo.compras where viaje=${viaje} and productor=${datos.productor} and cancelada_en is null
      and id=any(${ticket ? [ticket] : vigente?.datos.tickets.map((item: {id:string})=>item.id) ?? []}::uuid[])`;
  if (ticket && datos.accion==='emitir' && (await sql`select 1 from campo.documentos_compra d
    where d.viaje=${viaje} and d.ticket is null and not exists(select 1 from campo.documentos_compra n where n.anterior=d.id)
      and d.datos->'tickets' @> ${sql.json([{id:ticket}])}::jsonb`).length) {
    throw new ConflictException('El ticket ya está cubierto por una remisión histórica agrupada.');
  }
  if (!carga.completa) throw new ConflictException('Confirma el peso y aprueba el precio de todos los tickets.');
  if (vigente && (await sql`select 1 from campo.saldos_productor s where s.id=${vigente.id}
    and ${carga.total}::numeric>s.reconocido and exists(
      select 1 from campo.excedentes_productor e join campo.documentos_compra a on a.id=e.origen
      where e.reverso is null and a.viaje=s.viaje and a.productor=s.productor and a.ticket is not distinct from s.ticket)`).length) {
    throw new ConflictException('El reemplazo dejaría sin respaldo un excedente aplicado o devuelto.');
  }
  const version = Number(vigente?.version ?? 0) + 1;
  const folio = ticket ? carga.folio : vigente!.folio.replace(/-R[0-9]+$/, '') + '-R' + (version - 1);
  const documento = { folio, fecha:datos.fecha, productor:datos.productor, viaje:expediente.reference,
    tickets:carga.tickets,total:carga.total };
  const pdf = await pdfRemision(documento);
  const [nuevo] = await sql`insert into campo.documentos_compra(negocio,viaje,productor,ticket,folio,version,
    fecha,actor,motivo,anterior,datos,total,pdf) values(${negocio},${viaje},${datos.productor},${ticket},${folio},${version},
    ${datos.fecha},${actor},${datos.accion === 'reemplazar' ? datos.motivo : null},${vigente?.id ?? null},
    ${sql.json(documento)},${carga.total},${pdf}) returning id,folio`;
  return nuevo;
}
