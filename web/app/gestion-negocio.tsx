'use client';

import { useState, type FormEvent } from 'react';
import { TablaRegistros } from './tabla-registros';
import { fechaLocal } from './fecha-local';
import { useConsulta, type Consulta } from './gestion-viaje';

const moneda=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
const pesos=(v:string | number | null)=>v==null ? '—' : moneda.format(Number(v));
type Guardar=(e:FormEvent<HTMLFormElement>, preparar:(datos:FormData)=>object|Promise<object>)=>Promise<void>;
function useGuardar(ruta:string,consultar:Consulta,recargar:()=>Promise<void>,setMensaje:(m:string)=>void) {
  const [ocupado,setOcupado]=useState(false);
  const guardar:Guardar=async(e,preparar)=>{
    e.preventDefault();
    const form=e.currentTarget;
    setOcupado(true);setMensaje('');
    try {
      await consultar(ruta,await preparar(new FormData(form)));
      await recargar();
      form.reset();delete form.dataset.dirty;setMensaje('Registro guardado.');
    } catch(error) { setMensaje(error instanceof Error ? error.message : 'No se pudo guardar.'); }
    finally { setOcupado(false); }
  };
  return { ocupado,guardar };
}

export type FichaOperativa={ id:string;tipo:'productor'|'finca'|'chofer'|'vehiculo';nombre:string;activo:boolean;
  datos:{tipoVehiculo?:string;tara?:string;canastos?:string;productor?:string} };
const tipos={productor:'Productor',finca:'Finca',chofer:'Chofer',vehiculo:'Vehículo'};
export function Catalogos({ ruta,consultar }: { ruta:string;consultar:Consulta }) {
  const {datos,mensaje,setMensaje,recargar}=useConsulta<FichaOperativa[]>(consultar,ruta);
  const {guardar,ocupado}=useGuardar(ruta,consultar,recargar,setMensaje);
  const [editar,setEditar]=useState<FichaOperativa>();
  const [tipo,setTipo]=useState<FichaOperativa['tipo']>('productor');
  return <details><summary>Catálogos operativos</summary>
    {mensaje && <p role="status">{mensaje}</p>}
    <button type="button" disabled={ocupado} onClick={()=>{setTipo('productor');setEditar({id:'',tipo:'productor',nombre:'',activo:true,datos:{}});}}>Agregar ficha</button>
    <TablaRegistros nombre="Catálogo operativo" columnas={['Tipo','Nombre','Estado',{titulo:'Datos',detalle:true}]}
      filas={(datos ?? []).map(f=>({id:f.id,celdas:[tipos[f.tipo],f.nombre,f.activo ? 'Activa' : 'Inactiva',
        [f.datos.tipoVehiculo,f.datos.tara && f.datos.tara+' kg de tara',
          f.datos.canastos && f.datos.canastos+' canastos',datos?.find(p=>p.id===f.datos.productor)?.nombre].filter(Boolean).join(' · ') || null],
        acciones:<button type="button" className="secondary" disabled={ocupado} onClick={()=>{setTipo(f.tipo);setEditar(f);}}>Editar</button> }))} />
    {editar && <form key={editar.id} className="captura" onSubmit={e=>void guardar(e,f=>({
      id:editar.id || undefined,tipo,nombre:f.get('nombre'),activo:f.has('activo'),
      datos:Object.fromEntries(['tipoVehiculo','tara','canastos','productor'].flatMap(k=>f.get(k) ? [[k,f.get(k)]] : [])),
    }))}>
      <label>Tipo<select value={tipo} disabled={!!editar.id} onChange={e=>setTipo(e.target.value as FichaOperativa['tipo'])}>
        {Object.entries(tipos).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>{tipo==='vehiculo' ? 'Placas' : 'Nombre'}<input name="nombre" defaultValue={editar.nombre} maxLength={100} required /></label>
      {tipo==='vehiculo' && <>
        <label>Tipo de vehículo<select name="tipoVehiculo" defaultValue={editar.datos.tipoVehiculo || ''}>
          <option value="">Selecciona</option>{['Torton','Rabón','Camioneta','Jaula'].map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Tara (kg)<input name="tara" defaultValue={editar.datos.tara} inputMode="decimal" /></label>
        <label>Canastos<input name="canastos" defaultValue={editar.datos.canastos} inputMode="numeric" /></label>
      </>}
      {tipo==='finca' && <label>Productor<select name="productor" defaultValue={editar.datos.productor || ''}>
        <option value="">Sin productor vinculado</option>{datos?.filter(f=>f.tipo==='productor').map(f=><option key={f.id} value={f.id}>{f.nombre}</option>)}</select></label>}
      <label className="casilla"><input type="checkbox" name="activo" defaultChecked={editar.activo} />Activa</label>
      <div className="acciones"><button disabled={ocupado}>Guardar ficha</button>
        <button type="button" className="secondary" disabled={ocupado} onClick={()=>setEditar(undefined)}>Cerrar</button></div>
    </form>}
  </details>;
}

type Compra={id:string;folio:string;productor:string;por_pagar:string;por_recuperar:string};
type Factura={id:string;referencia:string;cliente:string;concepto:string;saldo:string;viajes:{viaje:string;folio:string;saldo:string}[]};
type Saldos={compras:Compra[];cobros:Factura[];movimientos:{id:string;tipo:string;origen:string;destino?:string;importe:string;fecha:string;referencia:string}[]};
export function Excedentes({ruta,consultar,cambio,revision}: {ruta:string;consultar:Consulta;cambio:()=>Promise<unknown>;revision:number}) {
  const {datos,mensaje,setMensaje,recargar}=useConsulta<Saldos>(consultar,ruta,revision);
  const {guardar,ocupado}=useGuardar(ruta,consultar,async()=>{await recargar();await cambio();},setMensaje);
  const [tipo,setTipo]=useState('productor'),[origen,setOrigen]=useState(''),[destino,setDestino]=useState('');
  const compra=datos?.compras.find(f=>f.id===origen),factura=datos?.cobros.find(f=>f.id===origen);
  const orígenes=tipo==='productor' ? datos?.compras.filter(c=>Number(c.por_recuperar)>0).map(c=>({id:c.id,etiqueta:c.folio+' · '+c.productor,disponible:c.por_recuperar})) :
    datos?.cobros.filter(c=>c.concepto==='producto' && Number(c.saldo)<0).map(c=>({id:c.id,etiqueta:c.referencia+' · '+c.cliente,disponible:String(-Number(c.saldo))}));
  const destinos=tipo==='productor' ? datos?.compras.filter(c=>c.id!==origen && c.productor===compra?.productor && Number(c.por_pagar)>0)
    .map(c=>({id:c.id,etiqueta:c.folio})) : datos?.cobros.filter(c=>c.id!==origen && c.cliente===factura?.cliente && Number(c.saldo)>0).map(c=>({id:c.id,etiqueta:c.referencia}));
  const destinoProducto=tipo==='cliente' && datos?.cobros.find(c=>c.id===destino && c.concepto==='producto');
  return <details><summary>Excedentes y saldos a favor</summary>
    {mensaje && <p role="status">{mensaje}</p>}
    <form className="captura" onSubmit={e=>void guardar(e,f=>({ tipo,origen,destino:destino || undefined,
      viaje:destinoProducto ? f.get('viaje') : undefined,fecha:f.get('fecha'),importe:f.get('importe'),referencia:f.get('referencia') }))}>
      <label>Tipo<select value={tipo} onChange={e=>{setTipo(e.target.value);setOrigen('');setDestino('');}}>
        <option value="productor">Excedente de productor</option><option value="cliente">Saldo a favor de cliente</option></select></label>
      <label>Origen<select value={origen} required onChange={e=>{setOrigen(e.target.value);setDestino('');}}>
        <option value="">Selecciona un origen</option>{orígenes?.map(f=><option value={f.id} key={f.id}>{f.etiqueta} · {pesos(f.disponible)}</option>)}</select></label>
      <label>Destino<select value={destino} onChange={e=>setDestino(e.target.value)}>
        <option value="">Registrar devolución</option>{destinos?.map(f=><option value={f.id} key={f.id}>{f.etiqueta}</option>)}</select></label>
      {destinoProducto && <label>Viaje de la factura<select name="viaje" required>{destinoProducto.viajes.filter(v=>Number(v.saldo)>0)
        .map(v=><option key={v.viaje} value={v.viaje}>{v.folio} · {pesos(v.saldo)}</option>)}</select></label>}
      <label>Importe<input name="importe" inputMode="decimal" required /></label>
      <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
      <label>Referencia<input name="referencia" maxLength={200} required /></label>
      <button disabled={ocupado || !orígenes?.some(f=>f.id===origen)}>{destino ? 'Aplicar' : 'Registrar devolución'}</button>
    </form>
    <TablaRegistros nombre="Historial de excedentes" compacta columnas={['Origen','Destino','Fecha',
      {titulo:'Importe',numero:true},{titulo:'Referencia',detalle:true}]}
      filas={(datos?.movimientos ?? []).map(m=>({id:m.id,celdas:[m.origen,m.destino ?? 'Devolución',m.fecha,pesos(m.importe),m.referencia]}))} />
  </details>;
}

const medidas=[
  ['kg_comprados','Kilos comprados'],['kg_entregados','Kilos entregados'],['ventas','Ventas'],['compras','Compras'],['gastos','Gastos'],
  ['flete_cliente','Flete cliente'],['flete_chofer','Flete chofer'],['utilidad','Utilidad'],['por_pagar','Por pagar'],['por_cobrar','Por cobrar'],
] as const;
type Reporte={filas:(Record<typeof medidas[number][0],string> & {folio:string;cliente:string;fecha:string;estado:string})[];
  total:Record<typeof medidas[number][0],string|null> & {viajes:number}};
function csv(valor:string|number|null) {
  const texto=String(valor ?? '');
  const protegido=/^[\s]*[=+@-]/.test(texto) && !/^-?\d+(\.\d+)?$/.test(texto) ? "'"+texto : texto;
  return '"'+protegido.replaceAll('"','""')+'"';
}
function descargar(url:string,nombre:string) {
  const liga=document.createElement('a');liga.href=url;liga.download=nombre;liga.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ReporteNegocio({ruta,consultar}: {ruta:string;consultar:Consulta}) {
  const [datos,setDatos]=useState<Reporte>(),[mensaje,setMensaje]=useState(''),[ocupado,setOcupado]=useState(false);
  const hoy=fechaLocal();
  return <details><summary>Reporte de operación y saldos</summary>
    {mensaje && <p role="alert">{mensaje}</p>}
    <form className="captura" onSubmit={async e=>{
      e.preventDefault();setOcupado(true);setDatos(undefined);setMensaje('');
      const f=new FormData(e.currentTarget);
      try { setDatos(await consultar<Reporte>(ruta+'?'+new URLSearchParams({desde:String(f.get('desde')),hasta:String(f.get('hasta'))}))); }
      catch(err){setMensaje(err instanceof Error ? err.message : 'No se pudo generar el reporte.');}
      finally{setOcupado(false);}
    }}>
      <label>Desde<input name="desde" type="date" defaultValue={hoy.slice(0,8)+'01'} required /></label>
      <label>Hasta<input name="hasta" type="date" defaultValue={hoy} required /></label>
      <button disabled={ocupado}>Consultar periodo</button>
    </form>
    {datos && <><p>{datos.total.viajes} viajes</p>
      <button type="button" onClick={()=>{
        const filas=[['Folio','Cliente','Fecha','Estado',...medidas.map(m=>m[1])],
          ...datos.filas.map(f=>[f.folio,f.cliente,f.fecha,f.estado,...medidas.map(m=>f[m[0]])]),
          ['Total','',datos.total.viajes,'',...medidas.map(m=>datos.total[m[0]])]];
        descargar(URL.createObjectURL(new Blob(['\ufeff'+filas.map(f=>f.map(csv).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),'operacion-y-saldos.csv');
      }}>Exportar CSV</button>
      <TablaRegistros nombre="Operación y saldos" compacta columnas={['Folio',{titulo:'Cliente',detalle:true },
        {titulo:'Fecha',detalle:true},{titulo:'Estado',detalle:true},...medidas.map(([k,titulo])=>({titulo,numero:true,
          detalle:!['utilidad','por_pagar','por_cobrar'].includes(k)}))]}
        filas={datos.filas.map(f=>({id:f.folio,celdas:[f.folio,f.cliente,f.fecha,f.estado,
          ...medidas.map(([k])=>k.startsWith('kg_') ? f[k] : pesos(f[k]))]}))}
        total={['Totales',null,null,null,...medidas.map(([k])=>k.startsWith('kg_') ? datos.total[k] : pesos(datos.total[k]))]} />
    </>}
  </details>;
}

type Destino = {tipo:string;id:string;etiqueta:string};
const etiquetas:Record<string,string>={compra:'Ticket de origen',planta:'Ticket de planta',gasto:'Gasto',pago_productor:'Pago a productor',
  abono:'Abono al chofer',cobro:'Cobro',factura:'Factura'};
async function leerArchivo(archivo:FormDataEntryValue|null) {
  if (!(archivo instanceof File) || !archivo.size || archivo.size>4*1024*1024) throw Error('Selecciona un archivo de hasta 4 MB.');
  const asData=await new Promise<string>((resolver,rechazar)=>{
    const lector=new FileReader();lector.onload=()=>resolver(String(lector.result));lector.onerror=rechazar;lector.readAsDataURL(archivo);
  });
  return { archivo:asData.split(',')[1],nombre:archivo.name,mime:archivo.type };
}
type Descarga=(ruta:string)=>Promise<Blob>;
async function bajar(ruta:string,nombre:string,obtener:Descarga,setMensaje:(v:string)=>void) {
  try { descargar(URL.createObjectURL(await obtener(ruta)),nombre); }
  catch(err){setMensaje(err instanceof Error ? err.message : 'No se pudo descargar.');}
}
const opciones=(datos:Destino[])=><><option value="">Selecciona un registro</option>{datos.map(d=><option key={d.tipo+d.id}
  value={d.tipo+'/'+d.id}>{etiquetas[d.tipo]} · {d.etiqueta}</option>)}</>;
type EvidenciasEstado={destinos:Destino[];archivos:{id:string;tipo:string;registro:string;nombre:string;creada_en:string}[]};
export function Evidencias({ruta,consultar,obtener}: {ruta:string;consultar:Consulta;obtener:Descarga}) {
  const {datos,mensaje,setMensaje,recargar}=useConsulta<EvidenciasEstado>(consultar,ruta);
  const {guardar,ocupado}=useGuardar(ruta,consultar,recargar,setMensaje);
  return <details onToggle={e=>{if(e.currentTarget.open) void recargar().catch(err=>setMensaje(err.message));}}><summary>Evidencias adjuntas</summary>
    {mensaje && <p role="status">{mensaje}</p>}
    {!!datos?.destinos.length && <form className="captura" onSubmit={e=>void guardar(e,async f=>{
      const [tipo,registro]=String(f.get('registro')).split('/');
      return {tipo,registro,...await leerArchivo(f.get('archivo'))};
    })}>
      <label>Registro<select name="registro" required>{opciones(datos.destinos)}</select></label>
      <label>Foto o PDF<input type="file" name="archivo" accept="image/jpeg,image/png,image/webp,application/pdf" required /></label>
      <button disabled={ocupado}>Adjuntar evidencia</button>
    </form>}
    <TablaRegistros nombre="Archivos del viaje" columnas={['Archivo','Tipo',{titulo:'Registro',detalle:true },{titulo:'Fecha',detalle:true }]}
      filas={(datos?.archivos ?? []).map(a=>({id:a.id,celdas:[a.nombre,etiquetas[a.tipo],
        datos?.destinos.find(d=>d.id===a.registro && d.tipo===a.tipo)?.etiqueta,new Date(a.creada_en).toLocaleDateString('es-MX')],
        acciones:<button type="button" onClick={()=>void bajar(ruta+'/'+a.id,a.nombre,obtener,setMensaje)}>Descargar</button> }))} />
  </details>;
}

type FiscalEstado={destinos:Destino[];archivos:{uuid:string;nombre:string;datos:{total:string;moneda:string;emisor:string;receptor:string};
  registrado:string|null;diferencia:string|null;kg_xml?:string|null;kg_planta?:string|null;diferencia_kg?:string|null;cotejoPeso?:string;registros:{tipo:string;registro:string;etiqueta:string;importe:string}[]}[]};
export function ExpedienteFiscal({ruta,consultar,obtener}: {ruta:string;consultar:Consulta;obtener:Descarga}) {
  const {datos,mensaje,setMensaje,recargar}=useConsulta<FiscalEstado>(consultar,ruta);
  const {guardar,ocupado}=useGuardar(ruta,consultar,recargar,setMensaje);
  return <details><summary>Expediente fiscal</summary>
    {mensaje && <p role="status">{mensaje}</p>}
    <form className="captura" onSubmit={e=>void guardar(e,async f=>({accion:'cargar',...await leerArchivo(f.get('xml'))}))}>
      <label>XML del CFDI<input type="file" name="xml" accept=".xml,text/xml,application/xml" required /></label>
      <button disabled={ocupado}>Cargar XML</button>
    </form>
    <TablaRegistros nombre="Conciliación de CFDI" compacta columnas={['UUID',{titulo:'Emisor',detalle:true},{titulo:'Receptor',detalle:true},
      {titulo:'Total XML',numero:true},{titulo:'Importe registrado',numero:true,detalle:true},{titulo:'Diferencia',numero:true},'Cotejo de peso']}
      filas={(datos?.archivos ?? []).map(a=>({id:a.uuid,celdas:[a.uuid,a.datos.emisor,a.datos.receptor,
        a.datos.total+' '+a.datos.moneda,pesos(a.registrado),a.diferencia==null ? 'Pendiente de cotejo' : pesos(a.diferencia),a.cotejoPeso ?? '—'],
        acciones:<button type="button" className="secondary" onClick={()=>void bajar(ruta+'/'+a.uuid+'/xml',a.nombre,obtener,setMensaje)}>XML</button>,
        contenido:<>
          {a.cotejoPeso && <TablaRegistros nombre="Peso facturado y de planta" compacta columnas={['Fuente',{titulo:'Peso (kg)',numero:true}]}
            filas={[['CFDI',a.kg_xml],['Tickets confirmados de planta',a.kg_planta],['Diferencia',a.diferencia_kg]]
              .map(([fuente,kg])=>({id:fuente!,celdas:[fuente,kg == null ? 'Pendiente' : Number(kg).toLocaleString('es-MX',{maximumFractionDigits:6})]}))} />}
          <TablaRegistros nombre="Registros vinculados" compacta columnas={['Tipo','Registro',{titulo:'Importe',numero:true}]}
            filas={a.registros.map(r=>({id:r.tipo+r.registro,celdas:[etiquetas[r.tipo],r.etiqueta,pesos(r.importe)]}))} />
          {!!datos?.destinos.length && <form className="captura" onSubmit={e=>void guardar(e,f=>{
            const [tipo,registro]=String(f.get('registro')).split('/');
            return {accion:'vincular',uuid:a.uuid,tipo,registro};
          })}><label>Registro<select name="registro" required>{opciones(datos.destinos)}</select></label><button disabled={ocupado}>Vincular</button></form>}
        </> }))} />
  </details>;
}
