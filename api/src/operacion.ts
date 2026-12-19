import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type postgres from 'postgres';
import { z } from 'zod';
import { cancelarViaje } from './cancelaciones';
import { generarReporteCompra } from './reportes-compra';

type Sql = postgres.TransactionSql;
const texto = z.string().trim().min(1).max(200);
const decimal = (escala: number) => z.string().trim().regex(
  new RegExp('^\\d{1,9}(\\.\\d{1,' + escala + '})?$'),
);
const dinero = decimal(2);
const peso = decimal(3).refine(value => Number(value) > 0);
const tarifa = decimal(4);

const conceptosTicket = ['corte','estiba','flete local','vaciado','pasaje'] as const;

const gasto = z.object({
  ticket: z.uuid().optional(), concepto: texto, fecha: z.iso.date(),
  beneficiario: z.string().trim().min(1).max(254), tarifa: tarifa.optional(), importe: dinero,
  origen: z.enum(['directo','mensaje','llamada']), motivo: texto.optional(),
});

const datosTicket = z.object({
  folio: z.string().trim().max(202).refine(value => value.replace(/^(?:c-)+/i, '').trim().length > 0, 'Captura el Folio de compra.'), finca: texto, variedad: z.enum(['Cayena','MD2','Champaca','Otra']),
  descripcion: texto.optional(), kg: peso,
  bruto: peso.optional(), tara: decimal(3).optional(), descuentos: decimal(3).optional(),
});

const escenarioCompra = z.object({
  kg: peso, merma: decimal(4).refine(value => Number(value) <= 100),
  gastos: dinero,
  partidas: z.array(z.object({ productor: texto, kg: peso, tarifa, gastos: dinero })).max(100),
});

const conceptosUnitarios = [
  'canastos','escalera','flete local','pasaje','mandados','combustible propio','agua','lonches','otro',
] as const;
const partidaGasto = z.union([
  z.object({
    concepto: z.enum(conceptosUnitarios),
    cantidad: z.string().regex(/^[1-9][0-9]{0,8}$/),
    tarifaUnitaria: dinero.refine(value => Number(value) > 0),
  }),
  z.object({ concepto: z.enum(conceptosTicket), tarifa: tarifa.refine(value => Number(value) > 0) }),
  z.object({
    concepto: z.enum(['corte','estiba']),
    importe: dinero.refine(value => Number(value) > 0),
  }),
]);

const gastosCaptura = z.object({
    accion: z.literal('gastos'),
    ...gasto.pick({ fecha: true, beneficiario: true, origen: true, motivo: true, ticket: true }).shape,
    partidas: z.array(partidaGasto).min(1).max(conceptosUnitarios.length + 2)
      .refine(partidas => new Set(partidas.map(item => item.concepto)).size === partidas.length,
        'Agrega cada concepto una sola vez por captura.'),
  });

export const operacion = z.discriminatedUnion('accion', [
  z.object({ accion: z.literal('acuerdos'), fecha: z.iso.date(), producto: texto,
    chofer: texto, vehiculo: texto, placas: texto, venta: tarifa, fleteChofer: tarifa, fleteCliente: tarifa }),
  z.object({ accion: z.literal('precioVentaEstimado'), precio: tarifa.refine(value => Number(value) > 0), motivo: texto }),
  z.object({ accion: z.literal('plan'), kg: peso, merma: decimal(4).refine(x => Number(x) <= 100), gastos: dinero, oferta: tarifa.optional() }),
  escenarioCompra.extend({ accion: z.literal('simularCompra') }),
  escenarioCompra.extend({ accion: z.literal('guardarEscenario') }),
  datosTicket.extend({ accion: z.literal('compra'), claveCaptura: z.uuid().optional(), productor: texto.optional(), fincaId: z.uuid().optional(), tarifa: tarifa.optional(), reserva: dinero.default('0') }),
  datosTicket.extend({ accion: z.literal('corregirCompra'), ticket: z.uuid(),
    version: z.number().int().positive(), motivo: texto }),
  z.object({ accion: z.literal('confirmarCompra'), ticket: z.uuid(), version: z.number().int().positive() }),
  z.object({ accion: z.literal('aprobarPrecioCompra'), ticket: z.uuid(), version: z.number().int().positive(), tarifa }),
  gasto.extend({ accion: z.literal('gasto') }),
  z.object({ accion: z.literal('tarifaGasto'), ambito: z.enum(['viaje','finca','productor']),
    referencia: texto.optional(), concepto: z.enum(conceptosTicket), tarifa, motivo: texto }),
  gastosCaptura,
  z.object({ accion:z.literal('guardarBorradorGasto'), fecha:z.iso.date(),
    beneficiario:gasto.shape.beneficiario, concepto:z.enum(['corte','estiba']),
    tarifa:tarifa.refine(value => Number(value)>0) }),
  z.object({ accion:z.literal('completarBorradorGasto'), borrador:z.uuid(), ticket:z.uuid() }),
  z.object({ accion:z.literal('resolverCorreccionGasto'), correccion:z.uuid(),
    decision:z.enum(['aprobada','rechazada']), motivo:texto }),
  z.object({ accion:z.literal('asignarBeneficiarioGasto'), gasto:z.uuid(), beneficiario:gasto.shape.beneficiario }),
  z.object({ accion: z.literal('resolverGasto'), gasto: z.uuid(), estado: z.enum(['aprobado','devuelto']),
    motivo: texto.optional() }),
  z.object({ accion: z.literal('resolverLoteGastos'), gastos:z.array(z.uuid()).min(1).max(100),
    estado:z.enum(['aprobado','devuelto']), motivo:texto.optional() }),
  z.object({ accion: z.literal('revision'), gasto: z.uuid(), estado: z.enum(['aprobado','devuelto']),
    importe: dinero, motivo: texto }),
  z.object({ accion: z.literal('entrega'), fecha: z.iso.date().optional() }),
  z.object({ accion: z.literal('ticketFabrica'), folio: texto, fecha: z.iso.date(), kg: peso,
    bruto: peso.optional(), tara: decimal(3).optional(), descuentos: decimal(3).optional(), motivo: texto.optional() }),
  z.object({ accion: z.literal('confirmarPlanta'), folio: texto, kg: peso, fecha: z.iso.date() }),
  z.object({ accion: z.literal('recepcion'), folio: texto, sap: texto, orden: texto,
    fecha: z.iso.date(), kgCorreo: peso, venta: dinero.optional(), precio: tarifa.optional(), motivo: texto.optional() }),
  z.object({ accion: z.literal('abono'), fecha: z.iso.date(), importe: dinero.refine(x => Number(x) > 0), referencia: texto }),
  z.object({ accion: z.literal('cancelarViaje'), motivo: texto }),
  z.object({ accion: z.literal('cancelarCompra'), ticket: z.uuid(), motivo: texto }),
  z.object({ accion: z.literal('cierre'), motivo: texto, confirmarDescarte: z.string().regex(/^[a-f0-9]{32}$/).optional() }),
]);

export async function expediente(sql: Sql, viaje: string, incluirTarifas = true) {
  const [resumen] = await sql`
    with base as (
      select t.reference folio_viaje, t.customer, t.acuerdos, nullif(t.apertura->>'kg','') kg_previstos, t.acuerdos->>'fecha' fecha_viaje,
        'C-' || case when t.consecutivo_compra<10 then '0' else '' end || t.consecutivo_compra folio_compra, t.cerrado_en, t.reasignado_en, t.cancelado_en,t.revision_cancelacion, case when f.confirmado_en is not null then f.kg end kg_ticket,
        case when r.peso_validado_en is null or r.peso_validado_en=f.confirmado_en then r.kg_correo end kg_correo,
        case when r.peso_validado_en is null or r.peso_validado_en=f.confirmado_en then r.venta end venta,
        case when e.datos_salida is not null and f.confirmado_en is not null then e.kg-f.kg end diferencia_salida_kg,
        coalesce(c.kg,0) kg_capturados, coalesce(c.confirmados,0) kg_comprados,
        coalesce(c.kg,0)-coalesce(c.confirmados,0) kg_pendientes_confirmar, coalesce(c.importe,0) costo_compra,
        coalesce(g.total,0)+coalesce(traslado.gasto,0) gastos_aprobados, coalesce(g.pendientes,0) gastos_pendientes,
        g.resumen_gastos,
        coalesce(a.total,0)+coalesce(traslado.abono,0) abonos_chofer
      from campo.trips t
      left join campo.resumen_traslados_viaje traslado on traslado.viaje=t.id
      left join campo.recepciones r on r.viaje=t.id
      left join campo.tickets_fabrica f on f.viaje=t.id
      left join campo.remisiones_entrega e on e.viaje=t.id
      cross join lateral (
        select sum(kg) kg,sum(kg) filter(where peso_confirmado_en is not null) confirmados,sum(importe) importe
        from campo.compras where viaje=t.id and cancelada_en is null
      ) c
      cross join lateral (
        select sum(importe) filter(where estado='aprobado') total,
          count(*) filter(where estado<>'aprobado') pendientes,
          jsonb_build_object(
            'generalesAprobados',coalesce(sum(importe) filter(where estado='aprobado' and ticket is null),0)::text,
            'porFolioAprobados',coalesce(sum(importe) filter(where estado='aprobado' and ticket is not null),0)::text,
            'aprobados',coalesce(sum(importe) filter(where estado='aprobado'),0)::text,
            'pendientes',coalesce(sum(importe) filter(where estado='pendiente'),0)::text,
            'devueltos',coalesce(sum(importe) filter(where estado='devuelto'),0)::text
          ) resumen_gastos
        from campo.gastos where viaje=t.id
      ) g
      cross join lateral (select sum(importe) total from campo.abonos_chofer where viaje=t.id) a
      where t.id=${viaje}
    ), calculo as (
      select *, case when kg_previstos is not null then greatest(0, kg_previstos::numeric-kg_capturados) end kg_pendientes,
        round(kg_ticket * (acuerdos->>'fleteChofer')::numeric / 1000,2) flete_chofer,
        round(kg_ticket * (acuerdos->>'fleteCliente')::numeric / 1000,2) flete_cliente,
        case when kg_ticket=kg_correo then venta end venta_confirmada,
        case when kg_pendientes_confirmar=0 then nullif(kg_comprados,0)-kg_ticket end merma_kg
      from base
    ), resultado as (
      select *, costo_compra + gastos_aprobados + coalesce(flete_chofer,0) costo,
        round(100 * merma_kg / nullif(kg_comprados,0),2) merma_pct,
        flete_chofer-abonos_chofer saldo_chofer
      from calculo
    )
    select *, case when saldo_chofer is not null then greatest(saldo_chofer,0) end por_pagar_chofer,
      case when saldo_chofer is not null then greatest(-saldo_chofer,0) end por_recuperar_chofer,
      (select e.kg-kg_ticket from campo.remisiones_entrega e where e.viaje=${viaje}
      and e.datos_salida is not null) diferencia_salida_planta,
      (select sum(por_pagar) from campo.saldos_productor where viaje=${viaje}) saldo_productor_documentado,
      (select saldo from campo.saldos_linea_cobro where viaje=${viaje} and concepto='producto') saldo_producto,
      (select saldo from campo.saldos_linea_cobro where viaje=${viaje} and concepto='flete') saldo_flete,
      (select d.adelanto_agrupado from campo.saldos_linea_cobro l
       join campo.saldos_documento_cobro d on d.id=l.documento where l.viaje=${viaje} and l.concepto='flete') adelanto_flete_agrupado,
      venta_confirmada-costo resultado_producto,
      venta_confirmada+flete_cliente-costo resultado_total,
      case when venta_confirmada>0 then round(100*(venta_confirmada-costo)/venta_confirmada,2) end margen_producto,
      case when venta_confirmada+flete_cliente>0 then
        round(100*(venta_confirmada+flete_cliente-costo)/(venta_confirmada+flete_cliente),2) end margen_total
    from resultado`;
  const planes = await sql`
    with previsiones as (
      select p.*, kg*(1-merma/100) kg_recibidos, t.acuerdos
      from campo.planes p join campo.trips t on t.id=p.viaje where viaje=${viaje}
    ), importes as (
      select *, kg_recibidos*(acuerdos->>'venta')::numeric/1000 venta,
        kg_recibidos*(acuerdos->>'fleteCliente')::numeric/1000 flete_cliente,
        kg_recibidos*(acuerdos->>'fleteChofer')::numeric/1000 flete_chofer
      from previsiones
    ), topes as (
      select *, (venta+flete_cliente)*0.70-flete_chofer-gastos tope,
        coalesce((escenario->'resultado'->>'reserva')::numeric,round(venta*0.0125,2)) reserva from importes
    )
    select id, creado_en, kg, merma, gastos, oferta, escenario,
      round(venta+flete_cliente-flete_chofer-gastos-oferta*kg/1000,2) resultado_simulado,
      round(100*(venta+flete_cliente-flete_chofer-gastos-oferta*kg/1000)/nullif(venta+flete_cliente,0),2) margen_simulado,
      round(kg_recibidos,3) kg_recibidos,
      round(venta,2) venta, round(tope,2) tope_comercial, reserva,
      round(tope-reserva,2) tope_conservador, round((tope-reserva)*1000/kg,2) tope_por_tonelada
    from topes order by id`;
  const compras = await sql`
    select c.*,coalesce(g.aprobados,0)::text gastos_aprobados,
      (c.importe+coalesce(g.aprobados,0))::text costo_ticket
    from campo.compras c
    left join (
      select ticket,sum(importe) aprobados from campo.gastos
      where viaje=${viaje} and ticket is not null and estado='aprobado' group by ticket
    ) g on g.ticket=c.id
    where c.cancelada_en is null and c.viaje=${viaje} order by c.productor,c.finca,c.folio`;
  const comprasCanceladas = await sql`select id,folio,productor,finca,variedad,kg,cancelada_en::text
    from campo.compras where viaje=${viaje} and cancelada_en is not null
    order by cancelada_en desc,id`;
  const remisiones = await sql`with proveedores as (
      select productor,sum(kg) kg,sum(importe) importe,sum(reserva) reserva, count(*) filter(where tarifa is null) precios_pendientes
      from campo.compras where cancelada_en is null and viaje=${viaje} group by productor
    ), pesos as (
      select *, sum(kg) over(order by productor) acumulado, sum(kg) over() total from proveedores
    )
    select pesos.*, ${resumen.folio_compra} || '-' || r.sufijo folio,
      round(${planes[0]?.reserva ?? '0'}::numeric*acumulado/total,2)
      - round(${planes[0]?.reserva ?? '0'}::numeric*(acumulado-kg)/total,2) reserva_sugerida
    from pesos join campo.remisiones_compra r on r.viaje=${viaje} and r.productor=pesos.productor
    order by r.sufijo`;
  const gastos = await sql`select * from campo.gastos where viaje=${viaje} order by fecha,id`;
  const abonos = await sql`select * from campo.abonos_chofer where viaje=${viaje} order by fecha,id`;
  const [recepcion] = await sql`select *, fecha::text as fecha_capturada from campo.recepciones where viaje=${viaje}`;
  const [entrega] = await sql`select viaje,negocio,folio,fecha::text,kg,datos_salida from campo.remisiones_entrega where viaje=${viaje}`;
  const [ticketFabrica] = await sql`select viaje,folio,fecha::text,kg,confirmado_en,bruto,tara,descuentos from campo.tickets_fabrica where viaje=${viaje}`;
  const tarifas = incluirTarifas ? await sql`
    select r.ambito,r.referencia,r.concepto,r.tarifa from campo.tarifas_gasto r
    join campo.trips t on t.id=${viaje} and t.business_id=r.negocio
    where (r.ambito='viaje' and r.referencia=t.id::text)
      or r.ambito in ('finca','productor')
    order by r.ambito,r.referencia,r.concepto` : [];
  const sugerencias = incluirTarifas ? await tarifasPorTicket(sql,viaje) : [];
  return { resumen, planes, compras, comprasCanceladas, remisiones, gastos, abonos, recepcion, entrega, ticketFabrica, tarifas, sugerencias };
}

function tarifasPorTicket(sql: Sql, viaje: string, ticket?: string) {
  return sql`
    select distinct on (c.id,r.concepto) c.id ticket,r.concepto,r.tarifa,
      round(c.kg*r.tarifa/1000,2) importe
    from campo.compras c join campo.trips t on t.id=c.viaje
    join campo.tarifas_gasto r on r.negocio=t.business_id
      and ((r.ambito='viaje' and r.referencia=t.id::text)
        or (r.ambito='finca' and r.referencia=c.finca)
        or (r.ambito='productor' and r.referencia=c.productor))
    where c.viaje=${viaje} and c.cancelada_en is null
      ${ticket ? sql`and c.id=${ticket} and r.concepto in ('corte','estiba')` : sql``}
    order by c.id,r.concepto,case r.ambito when 'viaje' then 1 when 'finca' then 2 else 3 end`;
}

export async function borradoresAlCierre(sql: Sql, viaje: string) {
  const [estado] = await sql`select coalesce(jsonb_agg(to_jsonb(b) order by b.id),'[]'::jsonb) borradores,
    md5(jsonb_agg(to_jsonb(b) order by b.id)::text) huella
    from campo.borradores_gasto b where b.viaje=${viaje}`;
  return estado;
}

async function importesDeCorteYEstiba(sql: Sql, gastos: string[]) {
  const partidas = await sql`select g.id,c.folio,g.concepto,c.peso_confirmado_en,c.cancelada_en,
      round(c.kg*g.tarifa/1000,2)::text importe
    from campo.gastos g join campo.compras c on c.id=g.ticket
    where g.id=any(${gastos}::uuid[]) and lower(btrim(g.concepto)) in ('corte','estiba')`;
  for (const partida of partidas) {
    if (!partida.peso_confirmado_en || partida.cancelada_en) {
      throw new ConflictException('Confirma el peso de '+partida.folio+' antes de aprobar Corte o Estiba.');
    }
    if (!partida.importe || Number(partida.importe)<=0 || Number(partida.importe)>=1000000000000) {
      throw new ConflictException('Verifica la tarifa y el importe de '+partida.concepto+' en '+partida.folio+'.');
    }
  }
  return partidas;
}

export async function registrarOperacion(
  sql: Sql, viaje: string, negocio: string, datos: z.infer<typeof operacion>, rol: string, actor: string,
) {
  const [actual] = await sql`select customer,apertura,acuerdos,cerrado_en,reasignado_en,cancelado_en,revision_cancelacion from campo.trips where id=${viaje} for update`;
  if (datos.accion === 'compra' && datos.claveCaptura) {
    const [guardada] = await sql`select * from campo.compras where viaje=${viaje} and clave_captura=${datos.claveCaptura}`;
    if (guardada) return { nuevo:guardada, existente:true };
  }
  if (actual.cancelado_en && !(datos.accion === 'abono' && actual.revision_cancelacion === 'resuelta')) throw new ConflictException('El viaje está cancelado.');
  if (datos.accion === 'entrega') {
    const [existente] = await sql`select viaje,negocio,folio,fecha::text,kg,datos_salida from campo.remisiones_entrega where viaje=${viaje}`;
    if (existente) return { entrega: existente, existente: true };
  }
  if (actual.reasignado_en) throw new ConflictException('El expediente del viaje reasignado es de solo lectura.');
  if (actual.cerrado_en && !['gasto','gastos','asignarBeneficiarioGasto','revision','resolverCorreccionGasto','resolverGasto','resolverLoteGastos','abono'].includes(datos.accion)) {
    throw new ConflictException('El viaje ya está cerrado.');
  }
  if (!['acuerdos','cancelarViaje'].includes(datos.accion) && !actual.acuerdos) {
    throw new ConflictException('Registra los acuerdos del viaje primero.');
  }
  switch (datos.accion) {
    case 'cancelarViaje':
      return cancelarViaje(sql,viaje,rol,actor,datos.motivo);
    case 'cancelarCompra': {
      const [bloqueo] = await sql`select
        (exists(select 1 from campo.remisiones_entrega where viaje=${viaje})
          or exists(select 1 from campo.documentos_compra where viaje=${viaje})) remision,
        exists(select 1 from campo.gastos where viaje=${viaje} and estado<>'pendiente') revision,
        exists(select 1 from campo.abonos_chofer where viaje=${viaje}) abono,
        exists(select 1 from campo.lineas_cobro where viaje=${viaje} and not anulada) cobro`;
      if (bloqueo.remision || bloqueo.revision || bloqueo.abono || bloqueo.cobro) {
        throw new ConflictException('El viaje tiene documentos, gastos revisados o movimientos de pago. Requiere una corrección administrativa.');
      }
      const [vinculado] = await sql`select 1 from campo.gastos where viaje=${viaje} and ticket=${datos.ticket}`;
      if (vinculado) throw new ConflictException('La compra tiene gastos vinculados. Revísalos antes de cancelarla.');
      const [compra] = await sql`update campo.compras set cancelada_en=now(),version=version+1
        where id=${datos.ticket} and viaje=${viaje} and cancelada_en is null returning id,folio`;
      if (!compra) throw new NotFoundException('Compra activa no encontrada.');
      return { compra };
    }
    case 'acuerdos':
      if (actual.acuerdos) throw new ConflictException('Los acuerdos de este viaje ya quedaron fijos.');
      await sql`update campo.trips set acuerdos=${sql.json(datos)} where id=${viaje}`;
      break;
    case 'precioVentaEstimado': {
      const [emitida] = await sql`select 1 from campo.remisiones_entrega where viaje=${viaje}`;
      if (emitida) throw new ConflictException('La remisión ya conserva el precio de salida. Confirma el precio definitivo en recepción.');
      await sql`update campo.trips set acuerdos=jsonb_set(acuerdos,'{venta}',to_jsonb(${datos.precio}::text)) where id=${viaje}`;
      return { previo: actual.acuerdos.venta, nuevo: datos.precio };
    }
    case 'plan':
      await sql`insert into campo.planes(viaje,kg,merma,gastos,oferta)
        values(${viaje},${datos.kg},${datos.merma},${datos.gastos},${datos.oferta ?? null})`;
      break;
    case 'simularCompra':
    case 'guardarEscenario': {
      if (Number(actual.acuerdos.venta) <= 0) throw new BadRequestException('Registra el precio estimado de venta para simular.');
      const [resultado] = await sql`
        with partidas as (
          select coalesce(sum(kg),0) kg,coalesce(sum(round(kg*tarifa/1000,2)),0) costo,coalesce(sum(gastos),0) gastos
          from jsonb_to_recordset(${sql.json(datos.partidas)}::jsonb) as p(kg numeric,tarifa numeric,gastos numeric)
        ), registradas as (
          select coalesce(sum(kg),0) kg,coalesce(sum(coalesce(importe,importe_estimado)),0) costo,
            count(*) filter(where importe is null and importe_estimado is not null)::int con_sugerido,
            min(folio) filter(where importe is null and importe_estimado is null) sin_precio
          from campo.compras where cancelada_en is null and viaje=${viaje}
        ), carga as (
          select ${datos.kg}::numeric objetivo,registradas.kg comprometidos,partidas.kg propuestos,
            registradas.costo costo_comprometido,partidas.costo costo_propuesto,
            registradas.con_sugerido,registradas.sin_precio,
            ${datos.gastos}::numeric+partidas.gastos otros_gastos,
            (registradas.kg+partidas.kg)*(1-${datos.merma}::numeric/100) kg_recibidos
          from partidas cross join registradas
        ), ingresos as (
          select *,round(kg_recibidos*(${actual.acuerdos.venta}::numeric)/1000,2) venta,
            round(kg_recibidos*(${actual.acuerdos.fleteCliente}::numeric)/1000,2) flete_cliente,
            round(kg_recibidos*(${actual.acuerdos.fleteChofer}::numeric)/1000,2) flete_chofer
          from carga
        ), costos as (
          select *,round(venta*0.0125,2) reserva,
            costo_comprometido+costo_propuesto+otros_gastos+flete_chofer costo_total
          from ingresos
        )
        select *, greatest(0,objetivo-comprometidos-propuestos) kg_pendientes,
          venta+flete_cliente-costo_total-reserva utilidad,
          round(100*(venta+flete_cliente-costo_total-reserva)/nullif(venta+flete_cliente,0),2) margen,
          (comprometidos+propuestos=objetivo) carga_completa
        from costos`;
      if (resultado.sin_precio) {
        throw new BadRequestException(`El ticket ${resultado.sin_precio} no tiene precio sugerido. Aprueba su precio de compra para estimar el costo.`);
      }
      if (datos.accion === 'simularCompra') return { resultado, existente: true };
      if (!resultado.carga_completa) throw new BadRequestException('Las compras registradas y propuestas deben completar la carga prevista.');
      const escenario = { partidas: datos.partidas, resultado };
      const [nuevo] = await sql`insert into campo.planes(viaje,kg,merma,gastos,escenario)
        values (${viaje},${datos.kg},${datos.merma},${datos.gastos},${sql.json(escenario as unknown as postgres.JSONValue)})
        returning id`;
      return { resultado, nuevo };
    }
    case 'compra':
    case 'corregirCompra': {
      if (datos.variedad === 'Otra' && !datos.descripcion) throw new BadRequestException('Describe la variedad.');
      const variedad = datos.variedad === 'Otra' ? datos.descripcion! : datos.variedad;
      const [previo] = datos.accion === 'corregirCompra'
        ? await sql`select * from campo.compras where cancelada_en is null and viaje=${viaje} and id=${datos.ticket}`
        : [];
      if (datos.accion === 'corregirCompra') {
        if (!previo) throw new NotFoundException('Ticket de origen no encontrado.');
        if (previo.version !== datos.version) throw new ConflictException('El ticket cambió. Recarga el expediente antes de corregirlo.');
      }
      const traePesaje = datos.bruto != null || datos.tara != null || datos.descuentos != null;
      const bruto = traePesaje ? datos.bruto ?? null : previo?.bruto ?? null;
      const tara = traePesaje ? datos.tara ?? null : previo?.tara ?? null;
      const descuentos = traePesaje ? datos.descuentos ?? '0' : previo?.descuentos ?? null;
      if (traePesaje || bruto != null) {
        if (bruto == null || tara == null) throw new BadRequestException('Captura el peso bruto y la tara para cotejar el neto.');
        const [pesaje] = await sql`select ${bruto}::numeric-${tara}::numeric-${descuentos}::numeric=${datos.kg}::numeric coincide`;
        if (!pesaje.coincide) throw new BadRequestException('El peso neto impreso debe coincidir con bruto menos tara y descuentos.');
      }
      if (datos.accion === 'compra') {
        const [ficha] = await sql`select f.nombre finca,p.nombre productor from campo.catalogo_operativo f
          join campo.catalogo_operativo p on p.id::text=f.datos->>'productor' and p.negocio=f.negocio
            and p.tipo='productor' and p.activo
          where f.negocio=${negocio} and f.tipo='finca' and f.activo
            and case when ${datos.fincaId ?? null}::uuid is null then lower(f.nombre)=lower(${datos.finca})
              else f.id=${datos.fincaId ?? null}::uuid end
          for share of f,p`;
        if (!ficha) throw new BadRequestException('Vincula la finca con un productor activo en el catálogo.');
        const { productor, finca } = ficha;
        if (datos.productor && datos.productor !== productor) {
          throw new BadRequestException('La finca ya no pertenece al productor seleccionado. Recarga el expediente.');
        }
        await sql`insert into campo.remisiones_compra (viaje,productor,sufijo)
          select ${viaje},${productor},coalesce(max(sufijo),0)+1
          from campo.remisiones_compra where viaje=${viaje}
          on conflict (viaje,productor) do nothing`;
        const sugerido = tarifa.safeParse(actual.apertura?.compraSugerida);
        const precioSugerido = sugerido.success && Number(sugerido.data)>0 ? sugerido.data : null;
        const [nuevo] = await sql`insert into campo.compras(viaje,folio,finca,productor,variedad,kg,tarifa,reserva,clave_captura,
          bruto,tara,descuentos,precio_sugerido)
          values(${viaje},${datos.folio},${finca},${productor},${variedad},
          ${datos.kg},${datos.tarifa ?? null},${datos.reserva},${datos.claveCaptura ?? null},${bruto},${tara},${descuentos},${precioSugerido}) returning *`;
        const tarifas = (await tarifasPorTicket(sql,viaje,nuevo.id)).filter(item => Number(item.importe)>0);
        const gastos = tarifas.length ? await sql`
          insert into campo.gastos(viaje,ticket,concepto,fecha,tarifa,importe,origen)
          select ${viaje},${nuevo.id},p.concepto,(now() at time zone 'America/Mexico_City')::date,p.tarifa,p.importe,'automatico'
          from jsonb_to_recordset(${sql.json(tarifas.map(({concepto,tarifa,importe})=>({concepto,tarifa,importe})))}::jsonb)
            as p(concepto text,tarifa numeric,importe numeric)
          returning id,concepto,tarifa,importe` : [];
        await generarReporteCompra(sql, viaje, negocio, nuevo.id);
        return { nuevo, gastos };
      }
      const [nuevo] = await sql`update campo.compras set folio=${datos.folio},finca=${datos.finca},
        variedad=${variedad},peso_confirmado_en=case when kg=${datos.kg}::numeric then peso_confirmado_en end,
        kg=${datos.kg},bruto=${bruto},tara=${tara},descuentos=${descuentos},version=version+1 where id=${datos.ticket} returning *`;
      if (previo.kg !== nuevo.kg) {
        await sql`update campo.gastos set requiere_revision_ticket=true where viaje=${viaje} and ticket=${datos.ticket}`;
      }
      return { previo, nuevo };
    }
    case 'confirmarCompra':
    case 'aprobarPrecioCompra': {
      const [previo] = await sql`select * from campo.compras where cancelada_en is null and viaje=${viaje} and id=${datos.ticket}`;
      if (!previo) throw new NotFoundException('Ticket de finca no encontrado.');
      if (previo.version !== datos.version) throw new ConflictException('El ticket cambió. Recarga el expediente.');
      const [nuevo] = datos.accion === 'confirmarCompra'
        ? await sql`update campo.compras set peso_confirmado_en=now(),version=version+1 where id=${datos.ticket} returning *`
        : await sql`update campo.compras set tarifa=${datos.tarifa},version=version+1
          where id=${datos.ticket} and tarifa is null returning *`;
      if (!nuevo) throw new ConflictException('El precio de compra ya está registrado.');
      return { previo,nuevo };
    }
    case 'tarifaGasto': {
      const referencia = datos.ambito === 'viaje' ? viaje : datos.referencia;
      if (!referencia) throw new BadRequestException('Indica la finca o el productor.');
      await sql`select pg_advisory_xact_lock(hashtextextended(
        concat_ws('|',${negocio}::text,${datos.ambito}::text,${referencia}::text,${datos.concepto}::text),0))`;
      const [previo] = await sql`select tarifa from campo.tarifas_gasto where negocio=${negocio}
        and ambito=${datos.ambito} and referencia=${referencia} and concepto=${datos.concepto}`;
      const [nuevo] = await sql`insert into campo.tarifas_gasto(negocio,ambito,referencia,concepto,tarifa)
        values (${negocio},${datos.ambito},${referencia},${datos.concepto},${datos.tarifa})
        on conflict (negocio,ambito,referencia,concepto) do update set tarifa=excluded.tarifa
        returning ambito,referencia,concepto,tarifa`;
      return { previo: previo ?? null,nuevo };
    }
    case 'guardarBorradorGasto': {
      const [borrador] = await sql`insert into campo.borradores_gasto(viaje,actor,fecha,beneficiario,concepto,tarifa)
        values (${viaje},${actor},${datos.fecha},${datos.beneficiario},${datos.concepto},${datos.tarifa})
        on conflict (viaje,actor,concepto) do update set fecha=excluded.fecha,
          beneficiario=excluded.beneficiario,tarifa=excluded.tarifa returning id`;
      return { borrador };
    }
    case 'completarBorradorGasto':
    case 'gasto':
    case 'gastos': {
      const borradorId = datos.accion==='completarBorradorGasto' ? datos.borrador : null;
      const entrada = datos.accion==='completarBorradorGasto' ? await (async () => {
        const [borrador] = await sql`select fecha::text,beneficiario,concepto,tarifa::text
          from campo.borradores_gasto where id=${datos.borrador} and viaje=${viaje} and actor=${actor}`;
        if (!borrador) throw new NotFoundException('Borrador de gasto no encontrado.');
        return gastosCaptura.parse({
          accion:'gastos',ticket:datos.ticket,fecha:borrador.fecha,beneficiario:borrador.beneficiario,
          origen:'directo',partidas:[{concepto:borrador.concepto,tarifa:borrador.tarifa}],
        });
      })() : datos;
      if (actual.cerrado_en && (!entrada.motivo || ['encargado','estibador'].includes(rol))) {
        throw new ConflictException('Un gasto posterior al cierre requiere captura administrativa y motivo.');
      }
      if (['encargado','estibador'].includes(rol) && entrada.origen !== 'directo') throw new BadRequestException('El origen reportado se captura por administración.');
      const partidas =
        entrada.accion === 'gasto' ? [entrada] : entrada.partidas;
      const [ticket] = entrada.ticket ? await sql`select kg from campo.compras
        where cancelada_en is null and viaje=${viaje} and id=${entrada.ticket}` : [];
      if (entrada.ticket && !ticket) throw new BadRequestException('Verifica el Folio de compra de este viaje.');
      const cambios = [];
      for (const partida of partidas) {
        const concepto = partida.concepto.toLocaleLowerCase('es-MX');
        if (concepto === 'combustible del camión') throw new BadRequestException('Registra ese pago como abono al flete.');
        const tarifaTonelada = 'tarifa' in partida ? partida.tarifa : undefined;
        const cantidad = 'cantidad' in partida ? partida.cantidad : null;
        const tarifaUnitaria = 'tarifaUnitaria' in partida ? partida.tarifaUnitaria : null;
        let importeCapturado: string;
        if (tarifaTonelada || (ticket && cantidad === null)) {
          if (!ticket || !tarifaTonelada || !conceptosTicket.some(permitido => permitido === concepto)) {
            throw new BadRequestException('Verifica el Folio de compra, el concepto y la tarifa por tonelada.');
          }
          const [calculo] = await sql`select total::text importe from
            (select round(${ticket.kg}::numeric * ${tarifaTonelada}::numeric / 1000,2) total) calculo
            where total > 0 and total < 1000000000000`;
          if (!calculo) throw new BadRequestException('Verifica el importe calculado del gasto.');
          if ('importe' in partida && entrada.accion === 'gasto') {
            if (Number(calculo.importe) !== Number(partida.importe) && !entrada.motivo) {
              throw new BadRequestException('Indica el motivo del ajuste de importe.');
            }
            importeCapturado = partida.importe;
          } else importeCapturado = calculo.importe;
        } else if ('importe' in partida) {
          if (conceptosUnitarios.some(permitido => permitido === concepto)) {
            throw new BadRequestException('Captura la cantidad y la tarifa unitaria del concepto.');
          }
          importeCapturado = partida.importe;
        } else {
          const [calculo] = await sql`select total::text importe from
            (select ${cantidad}::integer * ${tarifaUnitaria}::numeric total) calculo
            where total < 1000000000000`;
          if (!calculo) throw new BadRequestException('El importe calculado excede el límite del gasto.');
          importeCapturado = calculo.importe;
        }
        const [registro] = await sql`insert into campo.gastos
          (viaje,ticket,concepto,fecha,beneficiario,tarifa,importe,origen,motivo,cantidad,tarifa_unitaria)
          values(${viaje},${entrada.ticket ?? null},${concepto},${entrada.fecha},${entrada.beneficiario},
          ${tarifaTonelada ?? null},${importeCapturado},${entrada.origen},${entrada.motivo ?? null},${cantidad},${tarifaUnitaria})
          ${borradorId ? sql`on conflict (ticket,concepto) do update
            set fecha=excluded.fecha,beneficiario=excluded.beneficiario,tarifa=excluded.tarifa,
              importe=excluded.importe,origen=excluded.origen,requiere_revision_ticket=false
            where campo.gastos.origen='automatico' and campo.gastos.beneficiario is null and campo.gastos.estado='pendiente'` : sql``}
          returning id,concepto,importe,cantidad,tarifa_unitaria`;
        if (!registro) throw new ConflictException('Ya existe un gasto vinculado. Revisa el registro de este folio.');
        cambios.push(registro);
      }
      if (borradorId) await sql`delete from campo.borradores_gasto where id=${borradorId}`;
      return { gastos: cambios };
    }
    case 'asignarBeneficiarioGasto': {
      const [nuevo] = await sql`update campo.gastos set beneficiario=${datos.beneficiario}
        where viaje=${viaje} and id=${datos.gasto} and estado in ('pendiente','devuelto')
          and origen='automatico' and beneficiario is null returning id,beneficiario`;
      if (!nuevo) throw new ConflictException('El gasto cambió o ya tiene beneficiario. Recarga el expediente.');
      return { nuevo };
    }
    case 'resolverGasto':
    case 'resolverLoteGastos': {
      if (actual.cerrado_en && ['encargado','estibador'].includes(rol)) {
        throw new ForbiddenException('La revisión posterior al cierre corresponde a Administración.');
      }
      if (datos.estado === 'devuelto' && !datos.motivo) throw new BadRequestException('Indica el motivo de devolución.');
      const ids = datos.accion === 'resolverGasto' ? [datos.gasto] : datos.gastos;
      if (new Set(ids).size !== ids.length) throw new BadRequestException('Selecciona cada gasto una sola vez.');
      const previos = await sql`select id,estado,importe,requiere_revision_ticket,beneficiario from campo.gastos
        where viaje=${viaje} and id=any(${ids}::uuid[]) and estado='pendiente' for update`;
      if (previos.length !== ids.length) throw new ConflictException('La selección cambió. Recarga el expediente.');
      if (datos.estado === 'aprobado') {
        const [propio] = await sql`select 1 from campo.audit a
          cross join lateral jsonb_array_elements(coalesce(a.details->'cambios'->'gastos','[]')) g
          where a.business_id=${negocio} and a.actor_id=${actor} and a.action in ('gasto','gastos','completarBorradorGasto')
            and a.details->>'tripId'=${viaje} and (g->>'id')::uuid=any(${ids}::uuid[]) limit 1`;
        if (propio) {
          const [otro] = await sql`select 1 from campo.members m join campo.businesses b on b.id=m.business_id
            where m.business_id=${negocio} and m.user_id<>${actor} and
              (m.user_id=b.owner_id or m.role='administrador' or
                (m.role='encargado' and m.revisar_operaciones and ${!actual.cerrado_en} and exists(
                  select 1 from campo.assignments a where a.trip_id=${viaje} and a.user_id=m.user_id))) limit 1`;
          if (otro) throw new ConflictException('Otra persona autorizada debe aprobar los gastos que capturaste.');
          if (!datos.motivo) throw new BadRequestException('Indica el motivo para aprobar un gasto propio.');
        }
      }
      const importes = datos.estado==='aprobado' ? await importesDeCorteYEstiba(sql,ids) : [];
      if (datos.estado==='aprobado' && previos.some(gasto=>!gasto.beneficiario)) {
        throw new ConflictException('Indica el beneficiario del gasto antes de aprobarlo.');
      }
      const nuevos = await sql`update campo.gastos g set estado=${datos.estado},requiere_revision_ticket=false,
        motivo_resolucion=${datos.motivo ?? null},
        importe=coalesce((select p.importe from jsonb_to_recordset(${sql.json(importes.map(({id,importe})=>({id,importe})))}::jsonb)
          as p(id uuid,importe numeric) where p.id=g.id),g.importe)
        where viaje=${viaje} and g.id=any(${ids}::uuid[]) returning g.id,g.estado,g.importe`;
      return datos.accion === 'resolverGasto' ? { previo:previos[0],nuevo:nuevos[0] } : { previos,nuevos };
    }
    case 'revision': {
      const [previo] = await sql`select estado,importe from campo.gastos where viaje=${viaje} and id=${datos.gasto}`;
      if (!previo || previo.estado==='pendiente') throw new BadRequestException('Primero resuelve la revisión inicial del gasto.');
      const [propuesta] = await sql`insert into campo.correcciones_gasto
        (gasto,propuesto_por,previo_estado,previo_importe,estado_propuesto,importe_propuesto,motivo)
        values (${datos.gasto},${actor},${previo.estado},${previo.importe},${datos.estado},${datos.importe},${datos.motivo})
        on conflict (gasto) where decision is null do nothing returning id`;
      if (!propuesta) throw new ConflictException('El gasto ya tiene una corrección pendiente.');
      return { previo, propuesta };
    }
    case 'resolverCorreccionGasto': {
      const [previo] = await sql`select c.*,g.estado,g.importe,g.requiere_revision_ticket,g.beneficiario from campo.correcciones_gasto c
        join campo.gastos g on g.id=c.gasto where g.viaje=${viaje} and c.id=${datos.correccion}`;
      if (!previo || previo.decision) throw new ConflictException('La propuesta ya se resolvió o no está disponible.');
      if (datos.decision==='aprobada') {
        if (previo.propuesto_por===actor) {
          const [otro] = await sql`select 1 from campo.businesses b where b.id=${negocio}
            and (b.owner_id<>${actor} or exists(select 1 from campo.members m
              where m.business_id=b.id and m.user_id<>${actor} and m.role='administrador'))`;
          if (otro) throw new ConflictException('Otra persona autorizada debe aprobar la corrección.');
        }
        if (previo.estado!==previo.previo_estado || previo.importe!==previo.previo_importe) {
          throw new ConflictException('El gasto cambió. Rechaza la propuesta y registra una nueva.');
        }
        if (previo.estado_propuesto==='aprobado') {
          const [calculado] = await importesDeCorteYEstiba(sql,[previo.gasto]);
          if (!previo.beneficiario) throw new ConflictException('Indica el beneficiario del gasto antes de aprobarlo.');
          if (calculado && previo.requiere_revision_ticket && Number(calculado.importe)!==Number(previo.importe_propuesto)) {
            throw new ConflictException('El nuevo importe debe coincidir con el peso confirmado de '+calculado.folio+
              ' y su tarifa por tonelada ($'+calculado.importe+').');
          }
        }
        await sql`update campo.gastos set estado=${previo.estado_propuesto},importe=${previo.importe_propuesto},
          requiere_revision_ticket=false,motivo_resolucion=${datos.motivo} where id=${previo.gasto}`;
      }
      const [nuevo] = await sql`update campo.correcciones_gasto set decision=${datos.decision},resuelto_por=${actor},
        resuelto_en=now(),motivo_resolucion=${datos.motivo} where id=${datos.correccion} returning *`;
      return { nuevo };
    }
    case 'entrega':
      throw new BadRequestException('Prepara la remisión con los datos fiscales antes de emitir.');
    case 'ticketFabrica': {
      const [previo] = await sql`select viaje,folio,fecha::text,kg,confirmado_en,bruto,tara,descuentos from campo.tickets_fabrica where viaje=${viaje}`;
      if (previo && !datos.motivo) throw new BadRequestException('Indica el motivo de la corrección.');
      const [facturado] = await sql`select 1 from campo.lineas_cobro where viaje=${viaje} and concepto='producto' and not anulada`;
      if (facturado) throw new ConflictException('El viaje ya tiene factura. Registra la corrección en Cobranza.');
      const [entrega] = await sql`select datos_salida from campo.remisiones_entrega where viaje=${viaje}`;
      if (entrega?.datos_salida && (!datos.bruto || !datos.tara)) {
        throw new BadRequestException('Captura el peso bruto y la tara del ticket.');
      }
      if (datos.bruto && datos.tara) {
        const [valido] = await sql`select ${datos.bruto}::numeric-${datos.tara}::numeric-${datos.descuentos ?? '0'}::numeric=${datos.kg}::numeric coincide`;
        if (!valido.coincide) throw new BadRequestException('El neto debe coincidir con bruto menos tara y descuentos.');
      }
      const numeroFolio = datos.folio.replace(/^(?:f-)+/i, '').trim();
      if (!numeroFolio) throw new BadRequestException('Captura el folio impreso del ticket del cliente.');
      const [nuevo] = await sql`insert into campo.tickets_fabrica(viaje,folio,fecha,kg,bruto,tara,descuentos,confirmado_en)
        values(${viaje},${'F-' + numeroFolio},${datos.fecha},${datos.kg},${datos.bruto ?? null},${datos.tara ?? null},
          ${datos.descuentos ?? null},case when ${Boolean(entrega?.datos_salida)} then null else now() end)
        on conflict(viaje) do update set folio=excluded.folio,fecha=excluded.fecha,kg=excluded.kg,
          bruto=excluded.bruto,tara=excluded.tara,descuentos=excluded.descuentos,
          confirmado_en=case when campo.tickets_fabrica.kg=excluded.kg then campo.tickets_fabrica.confirmado_en end
        returning viaje,folio,fecha::text,kg,confirmado_en,bruto,tara,descuentos`;
      return { previo: previo ?? null, nuevo };
    }
    case 'confirmarPlanta': {
      const [ticket] = await sql`update campo.tickets_fabrica set confirmado_en=now()
        where viaje=${viaje} and folio=${datos.folio} and fecha=${datos.fecha} and kg=${datos.kg}
          and confirmado_en is null returning folio,kg,confirmado_en`;
      if (!ticket) throw new ConflictException('El ticket cambió o ya fue confirmado. Recarga el expediente.');
      return { ticket };
    }
    case 'recepcion': {
      const [entrega] = await sql`select folio,datos_salida from campo.remisiones_entrega where viaje=${viaje}`;
      if (!entrega || entrega.folio !== datos.folio) {
        throw new BadRequestException('El folio debe coincidir con la remisión de entrega del viaje.');
      }
      const [facturado] = await sql`select 1 from campo.lineas_cobro where viaje=${viaje} and concepto='producto' and not anulada`;
      if (facturado) throw new ConflictException('El viaje ya tiene factura. Registra la corrección en Cobranza.');
      let venta = datos.venta;
      if (entrega.datos_salida) {
        if (!datos.precio || Number(datos.precio) <= 0) throw new BadRequestException('Confirma el precio de venta por tonelada.');
        const [importe] = await sql`select round(kg*${datos.precio}::numeric/1000,2)::text venta,
          (${datos.precio}::numeric <> ${entrega.datos_salida.tarifa}::numeric) cambio
          from campo.tickets_fabrica where viaje=${viaje} and confirmado_en is not null and kg=${datos.kgCorreo}`;
        if (!importe) throw new BadRequestException('Confirma el peso de planta y coteja el peso del correo.');
        if (importe.cambio && !datos.motivo) throw new BadRequestException('Indica el motivo del cambio de precio.');
        venta = importe.venta;
      }
      if (!venta) throw new BadRequestException('Indica el importe confirmado.');
      const [previa] = await sql`select * from campo.recepciones where viaje=${viaje}`;
      if (previa && !datos.motivo) throw new BadRequestException('Indica el motivo de la corrección.');
      await sql`insert into campo.recepciones(viaje,negocio,cliente,folio,sap,orden,fecha,kg_correo,venta,precio_tonelada,peso_validado_en)
        values(${viaje},${negocio},${actual.customer.toLowerCase()},${datos.folio},${datos.sap.toUpperCase()},
        ${datos.orden},${datos.fecha},${datos.kgCorreo},${venta},
          ${entrega.datos_salida ? datos.precio ?? null : null},(select confirmado_en from campo.tickets_fabrica where viaje=${viaje} and ${Boolean(entrega.datos_salida)}))
        on conflict(viaje) do update set folio=excluded.folio,sap=excluded.sap,orden=excluded.orden,
        fecha=excluded.fecha,kg_correo=excluded.kg_correo,venta=excluded.venta,
          precio_tonelada=excluded.precio_tonelada,peso_validado_en=excluded.peso_validado_en`;
      return { previa: previa ?? null, nueva: datos };
    }
    case 'abono':
      if (actual.cancelado_en) {
        const {resumen}=await expediente(sql,viaje,false);
        const [permitido]=await sql`select ${datos.importe}::numeric<=${resumen.saldo_chofer}::numeric valido`;
        if (!permitido.valido) throw new ConflictException('El abono supera el saldo vigente del chofer.');
      }
      await sql`insert into campo.abonos_chofer(viaje,fecha,importe,referencia)
        values(${viaje},${datos.fecha},${datos.importe},${datos.referencia})`;
      break;
    case 'cierre': {
      const [estado] = await sql`select exists(select 1 from campo.recepciones r
        join campo.tickets_fabrica f using(viaje) where r.viaje=${viaje} and f.kg=r.kg_correo and f.confirmado_en is not null
          and (r.peso_validado_en is null or r.peso_validado_en=f.confirmado_en)) confirmado,
        exists(select 1 from campo.gastos where viaje=${viaje} and estado<>'aprobado') pendiente`;
      if (!estado.confirmado || estado.pendiente) {
        throw new ConflictException('Confirma la recepción y aprueba todos los gastos para cerrar.');
      }
      const { huella } = await borradoresAlCierre(sql, viaje);
      if (huella !== (datos.confirmarDescarte ?? null)) {
        throw new ConflictException(huella && !datos.confirmarDescarte
          ? 'Confirma el descarte de los borradores de Corte y Estiba para cerrar el viaje.'
          : 'Los borradores cambiaron. Recarga el expediente antes de confirmar el cierre.');
      }
      const borradoresDescartados = huella
        ? await sql`delete from campo.borradores_gasto where viaje=${viaje}
          returning id,actor,fecha::text,concepto,beneficiario,tarifa::text`
        : [];
      const [cierre] = await sql`update campo.trips set cerrado_en=now() where id=${viaje} returning cerrado_en`;
      return { ...cierre, borradoresDescartados };
    }
  }
  return datos;
}
