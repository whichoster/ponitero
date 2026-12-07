'use client';

import { TablaRegistros } from './tabla-registros';

import { useState } from 'react';
import { Apertura, type DatosApertura } from './apertura';
import type { FichaOperativa } from './gestion-negocio';
import { Volver } from './volver';

export function RevisionSolicitud({ inicial,puedeAprobar,puedeTomar,encargado,busy,catalogo,resolver }: {
  inicial:DatosApertura; puedeAprobar:boolean; puedeTomar:boolean; encargado:boolean; busy:boolean;
  catalogo:FichaOperativa[]; resolver:(payload:object)=>Promise<void>;
}) {
  const [accion,setAccion]=useState<'aprobar'|'editar'|'devolver'|'cancelar'>();
  if (accion && accion!=='cancelar') return <Apertura key={accion} inicial={inicial} catalogo={catalogo}
    motivo={accion==='devolver'} busy={busy} titulo={accion==='aprobar' ? 'Aprobar viaje' : accion==='editar' ? 'Guardar cambios' : 'Devolver solicitud'}
    camposExtra={accion==='aprobar' && encargado && puedeTomar &&
      <label className="casilla"><input type="checkbox" name="asignarme" />Asignarme como Encargado del viaje</label>}
    volver={()=>setAccion(undefined)}
    enviar={(event,datos)=>{
      const form=new FormData(event.currentTarget);
      void resolver({action:accion,datos,...(accion==='aprobar' && {asignarme:form.has('asignarme')}),
        ...(accion==='devolver' && {reason:form.get('reason')})});
    }} />;
  if (accion==='cancelar') return <form onSubmit={event=>{
    event.preventDefault();
    void resolver({action:'cancelar',reason:new FormData(event.currentTarget).get('reason'),confirm:true});
  }}>
    <p>La solicitud quedará cerrada para edición y aprobación.</p>
    <label>Motivo de cancelación<input name="reason" minLength={3} maxLength={300} required /></label>
    <div className="acciones"><Volver disabled={busy} onClick={()=>setAccion(undefined)} />
      <button disabled={busy}>Confirmar cancelación</button></div>
  </form>;
  return <div className="acciones">
    {puedeAprobar ? <button type="button" disabled={busy} onClick={()=>setAccion('aprobar')}>Revisar y aprobar</button> :
      <p>La cuenta solicitante ya no tiene una membresía operativa.</p>}
    <button type="button" disabled={busy} className="secondary" onClick={()=>setAccion('editar')}>Editar datos</button>
    {puedeTomar && <button type="button" disabled={busy} className="secondary"
      onClick={()=>void resolver({action:'tomar'})}>Asignarme como Encargado</button>}
    <button type="button" disabled={busy} className="secondary" onClick={()=>setAccion('devolver')}>Revisar y devolver</button>
    {!encargado && <button type="button" disabled={busy} className="secondary" onClick={()=>setAccion('cancelar')}>Cancelar solicitud</button>}
  </div>;
}

type Fila = Record<string, string>;
type Referencia = { reference: string; compras: Fila[]; ticket?: Fila; entrega?: Fila; gastos?: Fila[]; abonos?: Fila[] };

export function ReferenciaViaje({ cargar }: { cargar: () => Promise<Referencia> }) {
  const [datos, setDatos] = useState<Referencia>();
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  return <details onToggle={async event => {
    if (!event.currentTarget.open || datos || cargando) return;
    setCargando(true);
    setError('');
    try { setDatos(await cargar()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo consultar el viaje de origen.'); }
    finally { setCargando(false); }
  }}>
    <summary>Viaje original · referencia de solo lectura</summary>
    {cargando && <p>Cargando referencia…</p>}
    {error && <p role="alert">{error}</p>}
    {datos && <>
      <p>Folio original {datos.reference}</p>
      <TablaRegistros nombre="Registros del viaje original" compacta columnas={['Tipo','Referencia',
        { titulo:'Detalle',detalle:true },{ titulo:'Peso o importe',numero:true }]} filas={[
        ...datos.compras.map((item,i)=>({ id:'compra-'+i,celdas:['Ticket de finca',item.folio,item.finca,item.kg+' kg'] })),
        ...(datos.ticket ? [{ id:'planta',celdas:['Ticket de fábrica',datos.ticket.folio,datos.ticket.fecha,datos.ticket.kg+' kg'] }] : []),
        ...(datos.entrega ? [{ id:'remision',celdas:['Remisión',datos.entrega.folio,datos.entrega.fecha,datos.entrega.kg+' kg'] }] : []),
        ...(datos.gastos ?? []).map(item=>({ id:item.id,celdas:['Gasto',item.concepto,item.beneficiario+' · '+item.estado,'$'+item.importe+' MXN'] })),
        ...(datos.abonos ?? []).map(item=>({ id:item.id,celdas:['Abono',item.referencia,item.fecha,'$'+item.importe+' MXN'] })),
      ]} />
    </>}
  </details>;
}
