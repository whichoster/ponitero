'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { TablaRegistros } from './tabla-registros';
import { fechaLocal } from './fecha-local';
export type Consulta = <T>(ruta:string,datos?:object)=>Promise<T>;
type Solicitud = { id:string; viaje:string; reference:string; estado:string; motivo:string; motivo_resolucion?:string };
type Cancelacion = { role:string; solicita:boolean; abierto:boolean; revision?:string; saldosRevision?:{
    porPagarChofer:string|null;porRecuperarChofer:string|null;saldoProducto:string|null;saldoFlete:string|null;
    remision?:string;documentos:{folio:string;por_pagar:string}[]}; solicitudes:Solicitud[];
  respaldos:{id:string;etiqueta:string}[]; historial:{id:number;accion:string;fecha:string;motivo:string;email:string}[] };

export function useConsulta<T>(consultar:Consulta,ruta:string,revision=0) {
  const [datos,setDatos]=useState<T>();
  const [mensaje,setMensaje]=useState('');
  useEffect(()=>{
    let vigente=true;
    consultar<T>(ruta).then(r=>{ if(vigente) setDatos(r); }).catch(e=>{ if(vigente) setMensaje(e.message); });
    return ()=>{ vigente=false; };
  },[ruta,consultar,revision]);
  return {datos,mensaje,setMensaje,recargar:async()=>setDatos(await consultar<T>(ruta))};
}

export function CancelarViaje({ ruta,consultar,cancelar,cambio }: {
  ruta:string; consultar:Consulta; cancelar:(motivo:string)=>Promise<void>; cambio:()=>Promise<unknown>;
}) {
  const {datos:estado,mensaje,setMensaje,recargar}=useConsulta<Cancelacion>(consultar,ruta);
  const [ocupado,setOcupado]=useState(false);
  async function guardar(event:FormEvent<HTMLFormElement>,accion:string,solicitud?:string) {
    event.preventDefault();
    const form=event.currentTarget,datos=Object.fromEntries(new FormData(form));
    setOcupado(true);setMensaje('');
    try {
      if(accion==='directa') await cancelar(String(datos.motivo));
      else await consultar(ruta,{...datos,accion,solicitud});
      await recargar();
      form.reset();delete form.dataset.dirty;
      if (accion!=='directa') await cambio();
      setMensaje('Cambio guardado.');
    } catch(e) { setMensaje(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setOcupado(false); }
  }
  const pendiente=estado?.solicitudes.find(item=>item.estado==='pendiente');
  return <section>
    {mensaje && <p role="status">{mensaje}</p>}
    {estado?.abierto && (!estado.solicita || !pendiente) && <details>
      <summary>{estado.solicita ? 'Solicitar cancelación' : 'Cancelar viaje'}</summary>
      <form className="captura" onSubmit={e=>void guardar(e,estado.solicita ? 'solicitar' : 'directa')}>
        <label>Motivo<input name="motivo" required minLength={3} maxLength={200} /></label>
        <button disabled={ocupado}>{estado.solicita ? 'Confirmar solicitud' : 'Confirmar cancelación'}</button>
      </form>
    </details>}
    {!!estado?.solicitudes.length && <TablaRegistros nombre="Solicitudes de cancelación" columnas={['Motivo','Estado',
      {titulo:'Motivo de resolución',detalle:true}]}
      filas={estado.solicitudes.map(item=>({id:item.id,celdas:[item.motivo,item.estado.replaceAll('_',' '),item.motivo_resolucion],
        contenido:estado.abierto && estado.role!=='estibador' && item.estado==='pendiente' && <form className="captura" onSubmit={e=>{
          const boton=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
          void guardar(e,boton?.value || 'rechazar',item.id);
        }}><label>Motivo de resolución<input name="motivo" minLength={3} maxLength={300} required /></label>
          <div className="acciones"><button value="aprobar" disabled={ocupado}>Aprobar cancelación</button>
            <button value="rechazar" disabled={ocupado} className="secondary">Rechazar</button></div></form> }))} />}
    {estado?.revision && <section><h5>Revisión financiera</h5>
      <p>{estado.revision==='resuelta' ? 'Saldos confirmados.' : 'Pagos y cobros suspendidos mientras se revisan los saldos.'}</p>
      {estado.saldosRevision && <>
        {estado.saldosRevision.remision && <p>Remisión de entrega {estado.saldosRevision.remision}</p>}
        <TablaRegistros nombre="Saldos por confirmar" compacta columnas={['Concepto',{titulo:'Saldo (MXN)',numero:true}]}
          filas={[{ id:'chofer',celdas:['Por pagar al chofer',estado.saldosRevision.porPagarChofer ?? 'Pendiente'] },
            { id:'excedente-chofer',celdas:['Por recuperar del chofer',estado.saldosRevision.porRecuperarChofer ?? 'Pendiente'] },
            { id:'producto',celdas:['Por cobrar producto',estado.saldosRevision.saldoProducto] },
            { id:'flete',celdas:['Por cobrar flete',estado.saldosRevision.saldoFlete] },
            ...estado.saldosRevision.documentos.map(d=>({id:d.folio,celdas:['Compra '+d.folio,d.por_pagar]}))]} />
      </>}
      {estado.revision==='pendiente' && estado.role!=='estibador' && <form className="captura" onSubmit={e=>{
        const boton=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
        void guardar(e,boton?.value || 'confirmarSaldos');
      }}>
        <label>Resultado de la revisión<input name="motivo" required minLength={3} maxLength={300} /></label>
        <div className="acciones"><button value="confirmarSaldos" disabled={ocupado}>Confirmar saldos</button>
          <button value="solicitarAjuste" disabled={ocupado} className="secondary">Solicitar ajuste</button></div>
      </form>}
      {estado.revision==='ajuste_solicitado' && <>
        <p>Ajuste solicitado. Registra la corrección y su respaldo antes de confirmar los saldos.</p>
        {!['encargado','estibador'].includes(estado.role) && <form className="captura" onSubmit={e=>void guardar(e,'resolverAjuste')}>
          <label>Motivo<input name="motivo" required minLength={3} maxLength={300} /></label>
          <label>Respaldo del ajuste<select name="respaldo" required defaultValue="">
            <option value="">Selecciona un respaldo</option>
            {estado.respaldos.map(f=><option key={f.id} value={f.id}>{f.etiqueta}</option>)}
          </select></label>
          <button disabled={ocupado || !estado.respaldos.length}>Registrar resolución del ajuste</button>
        </form>}
      </>}
      <TablaRegistros nombre="Historial de revisión financiera" columnas={['Acción','Motivo',
        {titulo:'Responsable',detalle:true},{titulo:'Fecha',detalle:true}]}
        filas={estado.historial.map(h=>({id:h.id,celdas:[({
          cancelacion_confirmarSaldos:'Saldos confirmados',cancelacion_solicitarAjuste:'Ajuste solicitado',
          cancelacion_resolverAjuste:'Ajuste resuelto',
        } as Record<string,string>)[h.accion],h.motivo,h.email,new Date(h.fecha).toLocaleString('es-MX')]}))} />
    </section>}
  </section>;
}

export function SolicitudesCancelacion({ ruta,consultar,abrir }: { ruta:string;consultar:Consulta;abrir:(viaje:string)=>void }) {
  const {datos,mensaje}=useConsulta<Solicitud[]>(consultar,ruta);
  return <>{mensaje && <p role="alert">{mensaje}</p>}
    <TablaRegistros nombre="Solicitudes de cancelación" columnas={['Viaje','Estado','Motivo',{titulo:'Resolución',detalle:true}]}
      filas={(datos ?? []).map(f=>({id:f.id,celdas:[f.reference,f.estado.replaceAll('_',' '),f.motivo,f.motivo_resolucion],
        acciones:<button type="button" onClick={()=>abrir(f.viaje)}>Abrir viaje</button> }))} /></>;
}

type TrasladosEstado={ movimientos:{id:string;tipo:string;etiqueta:string;disponible:string}[];
  destinos:{id:string;reference:string}[]; historial:{id:string;origen:string;destino:string;fecha:string;importe:string;referencia:string}[] };
export function Traslados({ ruta,consultar,puedeTrasladar,actualizar }: {
  ruta:string;consultar:Consulta;puedeTrasladar:boolean;actualizar:()=>Promise<unknown>;
}) {
  const {datos:estado,mensaje,setMensaje,recargar}=useConsulta<TrasladosEstado>(consultar,ruta);
  const [ocupado,setOcupado]=useState(false);
  const disponibles=estado?.movimientos.filter(m=>Number(m.disponible)>0) ?? [];
  return <details><summary>Traslados de gastos y adelantos</summary>
    {mensaje && <p role="status">{mensaje}</p>}
    {puedeTrasladar && estado && !!disponibles.length && !!estado.destinos.length && <form className="captura" onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget,datos=Object.fromEntries(new FormData(form));
      setOcupado(true);
      try {
        await consultar(ruta,{...datos,tipo:disponibles.find(m=>m.id===datos.movimiento)?.tipo});
        await recargar();await actualizar();form.reset();delete form.dataset.dirty;setMensaje('Traslado registrado.');
      } catch(error){setMensaje(error instanceof Error ? error.message : 'No se pudo trasladar el movimiento.');}
      finally{setOcupado(false);}
    }}>
      <label>Movimiento<select name="movimiento" required>{disponibles.map(m=><option key={m.id} value={m.id}>{m.etiqueta} · {m.disponible} MXN</option>)}</select></label>
      <label>Viaje destino<select name="destino" required>{estado.destinos.map(v=><option key={v.id} value={v.id}>{v.reference}</option>)}</select></label>
      <label>Importe a trasladar<input name="importe" inputMode="decimal" required /></label>
      <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
      <label>Referencia<input name="referencia" maxLength={200} required /></label>
      <button disabled={ocupado}>Guardar traslado</button>
    </form>}
    {estado && <TablaRegistros nombre="Movimientos trasladados" compacta columnas={['Origen','Destino','Fecha',
      {titulo:'Importe',numero:true},{titulo:'Referencia',detalle:true}]}
      filas={estado.historial.map(m=>({id:m.id,celdas:[m.origen,m.destino,m.fecha,m.importe,m.referencia]}))} />}
  </details>;
}
