import { BadRequestException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';

export const periodoReporte=z.object({ desde:z.iso.date(),hasta:z.iso.date() });
export async function reporteNegocio(sql:postgres.TransactionSql,negocio:string,{desde,hasta}:z.infer<typeof periodoReporte>) {
  if (desde>hasta) throw new BadRequestException('La fecha inicial debe ser anterior o igual a la final.');
  const filas=await sql`
    with prorrateo_flete as (
      select l.viaje,
        greatest(l.saldo-greatest(d.adelanto_agrupado-coalesce(sum(greatest(l.saldo,0)) over (
          partition by l.documento order by t.created_at,t.id rows between unbounded preceding and 1 preceding),0),0),0) saldo
      from campo.saldos_linea_cobro l join campo.saldos_documento_cobro d on d.id=l.documento
      join campo.trips t on t.id=l.viaje
      where l.negocio=${negocio} and l.concepto='flete'
    ), base as (
      select t.id,t.reference folio,t.customer cliente,
        coalesce(nullif(t.apertura->>'fecha','')::date,nullif(t.acuerdos->>'fecha','')::date,
          (t.created_at at time zone 'America/Mexico_City')::date) fecha,
        case when t.cancelado_en is not null then 'Cancelado' when t.reasignado_en is not null then 'Reasignado'
          when t.cerrado_en is not null then 'Cerrado' else 'Abierto' end estado,
        coalesce(c.kg,0) kg_comprados,coalesce(f.kg,0) kg_entregados,
        coalesce(r.venta,0) ventas,
        coalesce(c.importe,0) compras,coalesce(g.importe,0)+coalesce(m.gasto,0) gastos,
        coalesce(round(f.kg*(t.acuerdos->>'fleteChofer')::numeric/1000,2),0) flete_chofer,
        case when r.viaje is not null then coalesce(round(f.kg*(t.acuerdos->>'fleteCliente')::numeric/1000,2),0)
          else 0 end flete_cliente,
        coalesce(a.importe,0)+coalesce(m.abono,0) abonos,
        coalesce(p.saldo,r.venta,0) saldo_producto,
        coalesce(l.saldo,case when r.viaje is not null then round(f.kg*(t.acuerdos->>'fleteCliente')::numeric/1000,2) end,0) saldo_flete,
        coalesce(sp.por_pagar,0)+coalesce(c.sin_documentar,0) saldo_productor
      from campo.trips t
      left join campo.tickets_fabrica f on f.viaje=t.id and f.confirmado_en is not null
      left join campo.recepciones r on r.viaje=t.id and r.kg_correo=f.kg
        and (r.peso_validado_en is null or r.peso_validado_en=f.confirmado_en)
      left join campo.resumen_traslados_viaje m on m.viaje=t.id
      left join campo.saldos_linea_cobro p on p.viaje=t.id and p.concepto='producto'
      left join prorrateo_flete l on l.viaje=t.id
      cross join lateral(
        select sum(i.kg) filter(where i.peso_confirmado_en is not null) kg,sum(i.importe) importe,
          sum(i.importe) filter(where not exists(
            select 1 from campo.saldos_productor d where d.viaje=t.id and (d.ticket=i.id or
              (d.ticket is null and d.datos->'tickets' @> jsonb_build_array(jsonb_build_object('id',i.id))))
          )) sin_documentar
        from campo.compras i where i.viaje=t.id and i.cancelada_en is null
      )c
      cross join lateral(select sum(importe) importe from campo.gastos where viaje=t.id and estado='aprobado')g
      cross join lateral(select sum(importe) importe from campo.abonos_chofer where viaje=t.id)a
      cross join lateral(select sum(por_pagar) por_pagar from campo.saldos_productor where viaje=t.id)sp
      where t.business_id=${negocio} and t.cancelado_en is null
    )
    select folio,cliente,fecha::text,estado,kg_comprados,kg_entregados,ventas,compras,gastos,flete_chofer,flete_cliente,
      ventas+flete_cliente-compras-gastos-flete_chofer utilidad,
      saldo_productor+greatest(flete_chofer-abonos,0) por_pagar,
      greatest(saldo_producto,0)+greatest(saldo_flete,0) por_cobrar
    from base where fecha between ${desde} and ${hasta} order by fecha,id`;
  const claves=['kg_comprados','kg_entregados','ventas','compras','gastos','flete_chofer','flete_cliente','utilidad','por_pagar','por_cobrar'] as const;
  const [total]=await sql`select count(*)::int viajes,sum(kg_comprados)::text kg_comprados,sum(kg_entregados)::text kg_entregados,
      sum(ventas)::text ventas,sum(compras)::text compras,sum(gastos)::text gastos,sum(flete_chofer)::text flete_chofer,
      sum(flete_cliente)::text flete_cliente,sum(utilidad)::text utilidad,sum(por_pagar)::text por_pagar,sum(por_cobrar)::text por_cobrar
    from jsonb_to_recordset(${sql.json(filas.map(f=>Object.fromEntries(claves.map(k=>[k,f[k]]))))}::jsonb)
      r(kg_comprados numeric,kg_entregados numeric,ventas numeric,compras numeric,gastos numeric,flete_chofer numeric,
        flete_cliente numeric,utilidad numeric,por_pagar numeric,por_cobrar numeric)`;
  return { filas,total };
}
