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
      where g.viaje=${viaje} and (g.ticket is null or g.ticket=c.id)
    ), conceptos as (
      select concepto from unnest(array['corte','estiba','canastos','escalera']) faltante(concepto)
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
