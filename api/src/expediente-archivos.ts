import { BadRequestException, NotFoundException } from '@nestjs/common';
import type postgres from 'postgres';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { z } from 'zod';

type Sql = postgres.TransactionSql;
const nombre=z.string().trim().min(1).max(200);
const archivo=z.string().min(1).max(5_592_408);
export const evidencia=z.object({ tipo:z.enum(['compra','planta','gasto','pago_productor','abono','cobro']),
  registro:z.uuid(),nombre,archivo,mime:z.enum(['application/pdf','image/png','image/jpeg','image/webp']) });
export const cargarXml=z.object({ nombre,archivo });
export const vincularXml=z.object({ uuid:z.uuid(),tipo:z.enum(['factura','compra','gasto','pago_productor','abono','cobro']),registro:z.uuid() });

function bytes(valor:string) {
  const dato=Buffer.from(valor,'base64');
  if (!dato.length || dato.length>4*1024*1024 || dato.toString('base64')!==valor) {
    throw new BadRequestException('El archivo debe tener un máximo de 4 MB y ser válido.');
  }
  return dato;
}

export async function registroRespaldado(sql:Sql,negocio:string,tipo:string,id:string) {
  const [fila]=await sql`select registro,viaje,importe,etiqueta from (
    select d.id registro,null::uuid viaje,coalesce(sum(l.importe-l.retencion),0) importe,d.referencia etiqueta
      from campo.documentos_cobro d left join campo.lineas_cobro l on l.documento=d.id
      where ${tipo}='factura' and d.negocio=${negocio} and d.id=${id} and d.concepto='producto' group by d.id
    union all select c.id,c.viaje,c.importe,c.folio from campo.compras c join campo.trips t on t.id=c.viaje
      where ${tipo}='compra' and t.business_id=${negocio} and c.id=${id}
    union all select f.viaje,f.viaje,null::numeric,f.folio from campo.tickets_fabrica f join campo.trips t on t.id=f.viaje
      where ${tipo}='planta' and t.business_id=${negocio} and f.viaje=${id}
    union all select g.id,g.viaje,g.importe,g.concepto from campo.gastos g join campo.trips t on t.id=g.viaje
      where ${tipo}='gasto' and t.business_id=${negocio} and g.id=${id}
    union all select p.id,d.viaje,p.importe,p.referencia from campo.pagos_productor p join campo.documentos_compra d on d.id=p.documento
      where ${tipo}='pago_productor' and d.negocio=${negocio} and p.id=${id}
    union all select a.id,a.viaje,a.importe,a.referencia from campo.abonos_chofer a join campo.trips t on t.id=a.viaje
      where ${tipo}='abono' and t.business_id=${negocio} and a.id=${id}
    union all select m.id,m.viaje,m.importe,m.referencia from campo.movimientos_cobro m
      where ${tipo}='cobro' and m.negocio=${negocio} and m.id=${id}
  ) r`;
  if (!fila) throw new NotFoundException('Registro de respaldo no encontrado.');
  return fila;
}

export async function guardarEvidencia(sql:Sql,negocio:string,viaje:string,actor:string,datos:z.infer<typeof evidencia>) {
  const registro=await registroRespaldado(sql,negocio,datos.tipo,datos.registro);
  if (registro.viaje!==viaje && !(datos.tipo==='cobro' && !registro.viaje && (await sql`select 1
    from campo.movimientos_cobro m join campo.lineas_cobro l on l.documento=m.documento
    where m.id=${datos.registro} and l.viaje=${viaje}`).length)) {
    throw new NotFoundException('El registro no pertenece al viaje.');
  }
  const contenido=bytes(datos.archivo);
  const valida=datos.mime==='application/pdf' ? contenido.subarray(0,5).toString()==='%PDF-' :
    datos.mime==='image/png' ? contenido.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) :
    datos.mime==='image/jpeg' ? contenido.subarray(0,3).equals(Buffer.from('ffd8ff','hex')) :
    contenido.subarray(0,4).toString()==='RIFF' && contenido.subarray(8,12).toString()==='WEBP';
  if (!valida) throw new BadRequestException('Adjunta una foto JPEG, PNG, WebP o un PDF válido.');
  const [fila]=await sql`insert into campo.evidencias_operativas(negocio,viaje,tipo,registro,nombre,mime,archivo,actor)
    values(${negocio},${viaje},${datos.tipo},${datos.registro},${datos.nombre},${datos.mime},${contenido},${actor}) returning id`;
  return fila;
}

const parser=new XMLParser({ ignoreAttributes:false,removeNSPrefix:true,processEntities:false,parseAttributeValue:false,attributeNamePrefix:'@' });
function partidasPeso(comprobante: any) {
  const conceptos = [comprobante?.Conceptos?.Concepto].flat();
  const partida = z.object({ '@ClaveUnidad':z.enum(['KGM','TNE']), '@Cantidad':z.string().regex(/^\d{1,14}(\.\d{1,6})?$/) });
  const resultado = z.array(partida).min(1).safeParse(conceptos);
  return resultado.success && comprobante?.['@TipoDeComprobante']==='I'
    ? resultado.data.map(item => ({ cantidad:item['@Cantidad'], factor:item['@ClaveUnidad']==='TNE' ? 1000 : 1 }))
    : null;
}

const datosXml=z.object({ uuid:z.uuid(), total:z.string().regex(/^\d{1,14}(\.\d{1,6})?$/),
  moneda:z.string().max(8),emisor:z.string().max(20),receptor:z.string().max(20),tipo:z.string().max(4),fecha:z.string().max(24) });
export async function guardarXml(sql:Sql,negocio:string,actor:string,entrada:z.infer<typeof cargarXml>) {
  const contenido=bytes(entrada.archivo);
  const xml=contenido.toString('utf8');
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(xml) || XMLValidator.validate(xml)!==true) throw new BadRequestException('El XML fiscal no es válido.');
  let comprobante;
  try { comprobante=parser.parse(xml).Comprobante; } catch { throw new BadRequestException('El XML fiscal no es válido.'); }
  const complementos=[comprobante?.Complemento].flat();
  const timbre=complementos.flatMap(c=>[c?.TimbreFiscalDigital].flat()).filter(Boolean);
  const parseado=datosXml.safeParse({ uuid:timbre.length===1 ? timbre[0]['@UUID']?.toLowerCase() : undefined,
    total:comprobante?.['@Total'],moneda:comprobante?.['@Moneda'],tipo:comprobante?.['@TipoDeComprobante'],
    fecha:comprobante?.['@Fecha'],emisor:comprobante?.Emisor?.['@Rfc'],receptor:comprobante?.Receptor?.['@Rfc'] });
  if (!parseado.success) throw new BadRequestException('El CFDI requiere timbre y datos fiscales legibles.');
  await sql`insert into campo.xml_fiscal(negocio,uuid,nombre,datos,archivo,actor)
    values(${negocio},${parseado.data.uuid},${entrada.nombre},${sql.json({...parseado.data,partidasPeso:partidasPeso(comprobante)})},${contenido},${actor})`;
  return { uuid:parseado.data.uuid };
}

export async function relacionarXml(sql:Sql,negocio:string,actor:string,datos:z.infer<typeof vincularXml>) {
  await registroRespaldado(sql,negocio,datos.tipo,datos.registro);
  const [archivo]=await sql`select 1 from campo.xml_fiscal where negocio=${negocio} and uuid=${datos.uuid}`;
  if (!archivo) throw new NotFoundException('XML no encontrado.');
  await sql`insert into campo.vinculos_xml_fiscal(negocio,uuid,tipo,registro,actor)
    values(${negocio},${datos.uuid},${datos.tipo},${datos.registro},${actor}) on conflict do nothing`;
  return { ok:true };
}

export async function expedienteFiscal(sql:Sql,negocio:string) {
  const archivos=await sql`select uuid,nombre,datos,creado_en from campo.xml_fiscal where negocio=${negocio} order by creado_en desc`;
  const vinculos=await sql`select uuid,tipo,registro from campo.vinculos_xml_fiscal where negocio=${negocio}`;
  const destinos=await sql`select 'factura' tipo,id,referencia etiqueta from campo.documentos_cobro where negocio=${negocio} and concepto='producto'
    union all select 'compra',c.id,c.folio from campo.compras c join campo.trips t on t.id=c.viaje where t.business_id=${negocio}
    union all select 'gasto',g.id,g.concepto || ' · ' || t.reference from campo.gastos g join campo.trips t on t.id=g.viaje where t.business_id=${negocio}
    union all select 'pago_productor',p.id,p.referencia from campo.pagos_productor p join campo.documentos_compra d on d.id=p.documento where d.negocio=${negocio}
    union all select 'abono',a.id,a.referencia from campo.abonos_chofer a join campo.trips t on t.id=a.viaje where t.business_id=${negocio}
    union all select 'cobro',m.id,m.referencia from campo.movimientos_cobro m where m.negocio=${negocio}`;
  const comparaciones=await Promise.all(vinculos.map(async v=>{
    const registro=await registroRespaldado(sql,negocio,v.tipo,v.registro);
    return { uuid:v.uuid,tipo:v.tipo,registro:v.registro,etiqueta:registro.etiqueta,importe:registro.importe };
  }));
  const reconciliacion=archivos.map(a=>{
    const registros=comparaciones.filter(v=>v.uuid===a.uuid);
    const baseFiscal=registros.some(v=>v.tipo==='factura') ? registros.filter(v=>v.tipo==='factura') : registros;
    return [a,registros,baseFiscal] as const;
  });
  return { destinos,archivos:await Promise.all(reconciliacion.map(async ([a,registros,baseFiscal])=>{
    const [total]=await sql`select sum(importe)::text registrado,
      case when ${a.datos.moneda}='MXN' then round(${a.datos.total}::numeric-sum(importe),2)::text end diferencia
      from jsonb_to_recordset(${sql.json(baseFiscal.map(v=>({importe:v.importe})))}::jsonb) r(importe numeric)`;
    const facturas = baseFiscal.filter(v => v.tipo==='factura').map(v => v.registro);
    if (!facturas.length) return { ...a,registros,...total };
    let partidas = a.datos.partidasPeso;
    if (partidas === undefined) {
      const [original] = await sql`select archivo from campo.xml_fiscal where negocio=${negocio} and uuid=${a.uuid}`;
      if (original) partidas = partidasPeso(parser.parse(original.archivo.toString('utf8')).Comprobante);
    }
    const [peso] = await sql`with xml as (
        select sum(cantidad*factor) kg from jsonb_to_recordset(${sql.json(partidas ?? [])}::jsonb)
          p(cantidad numeric,factor numeric)
      ), planta as (
        select case when count(*)=count(f.confirmado_en) then sum(f.kg) end kg
        from campo.lineas_cobro l left join campo.tickets_fabrica f on f.viaje=l.viaje
        where l.negocio=${negocio} and l.documento=any(${facturas}::uuid[]) and l.concepto='producto'
      )
      select xml.kg::text kg_xml,planta.kg::text kg_planta,(xml.kg-planta.kg)::text diferencia_kg from xml cross join planta`;
    const cotejoPeso = peso.diferencia_kg==null ? 'Pendiente de cotejo' :
      Number(peso.diferencia_kg)===0 ? 'Peso conciliado' : 'Diferencia pendiente de conciliación';
    return { ...a,registros,...total,...peso,cotejoPeso };
  })) };
}
