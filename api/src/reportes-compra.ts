import type postgres from 'postgres';

export async function generarReporteCompra(sql: postgres.TransactionSql, viaje: string, negocio: string, ticket: string) {
  await sql`
    with compra as (
      select c.id,c.folio,c.productor,c.kg,t.reference
      from campo.compras c join campo.trips t on t.id=c.viaje where c.id=${ticket}
    ), gastos as (
      select g.concepto,g.beneficiario,g.importe,g.estado,g.cantidad,g.tarifa_unitaria,g.tarifa,
        case when g.ticket is null then 'Viaje' else 'Ticket' end ambito,
        case when g.ticket is not null and g.tarifa is not null then c.kg end kg
      from campo.gastos g cross join compra c
      where g.viaje=${viaje} and lower(g.concepto) in ('corte','canastos') and (g.ticket is null or g.ticket=c.id)
    ), conceptos as (
      select concepto from unnest(array['corte','canastos']) faltante(concepto)
      where not exists(select 1 from gastos g where lower(g.concepto)=faltante.concepto)
    ), filas as (
      select to_jsonb(g) detalle from gastos g
      union all
      select jsonb_build_object('concepto',concepto,'estado','pendiente de captura') from conceptos
    )
    insert into campo.reportes_gastos_compra(ticket,datos)
    select c.id,to_jsonb(c) || jsonb_build_object('filas',(select jsonb_agg(detalle order by detalle->>'ambito',detalle->>'concepto') from filas),
      'total',(select coalesce(sum(importe) filter(where estado='aprobado'),0) from gastos))
    from compra c`;
  await sql`
    insert into campo.avisos_gastos_compra(ticket,destinatario)
    select ${ticket},a.user_id from campo.assignments a join campo.members m
      on m.business_id=${negocio} and m.user_id=a.user_id
    where a.trip_id=${viaje} and m.role in ('encargado','estibador')
    on conflict do nothing`;
}

export async function avisosGastosVigentes(sql: postgres.TransactionSql, negocio: string, destinatario: string) {
  return sql`
    with avisos as (
      select r.ticket,r.creado_en,c.folio,c.productor,c.kg,c.viaje,t.reference
      from campo.avisos_gastos_compra a
      join campo.reportes_gastos_compra r on r.ticket=a.ticket
      join campo.compras c on c.id=a.ticket
      join campo.trips t on t.id=c.viaje
      join campo.assignments asignacion on asignacion.trip_id=t.id and asignacion.user_id=a.destinatario
      where a.destinatario=${destinatario} and t.business_id=${negocio}
        and c.cancelada_en is null and t.cancelado_en is null and t.reasignado_en is null
      order by r.creado_en desc,r.ticket limit 100
    )
    select a.ticket,a.creado_en,jsonb_build_object(
      'folio',a.folio,'productor',a.productor,'kg',a.kg,'reference',a.reference,
      'filas',reporte.filas,'total',reporte.total
    ) datos
    from avisos a cross join lateral (
      select jsonb_agg(jsonb_build_object('concepto',conceptos.concepto,
        'estado',coalesce(g.estado,'pendiente de captura'),'beneficiario',g.beneficiario,
        'ambito',case when g.id is null then null when g.ticket is null then 'Viaje' else 'Ticket' end,
        'importe',g.importe,'cantidad',g.cantidad,'tarifa_unitaria',g.tarifa_unitaria,'tarifa',g.tarifa,
        'kg',case when g.ticket is not null and g.tarifa is not null then a.kg end
      ) order by conceptos.concepto,g.id) filas,
      coalesce(sum(g.importe) filter(where g.estado='aprobado'),0) total
      from (values ('corte'),('canastos')) conceptos(concepto)
      left join campo.gastos g on g.viaje=a.viaje and (g.ticket=a.ticket or g.ticket is null)
        and lower(g.concepto)=conceptos.concepto
    ) reporte order by a.creado_en desc,a.ticket`;
}
