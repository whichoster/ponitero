'use client';

import { useState } from 'react';
import { useConsulta, type Consulta } from './gestion-viaje';
import { TablaRegistros } from './tabla-registros';

type Nota={ tipo:'entrega'|'compra'|'flete';id:string;folio:string;fecha:string;estado:string;archivo:boolean;motivo?:string };
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const nombres={entrega:'Entrega a la empresa',compra:'Compra al productor',flete:'Flete'};
export async function descargarNota(obtener:(ruta:string)=>Promise<Blob>,ruta:string,nombre:string) {
  const url=URL.createObjectURL(await obtener(ruta));
  const enlace=document.createElement('a');
  enlace.href=url;
  enlace.download=nombre.replace(/[^a-z0-9._-]/gi,'-');
  enlace.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function NotasEmitidas({ viaje,cobranza,consultar,obtener }: {
  viaje:string; cobranza:string; consultar:Consulta; obtener:(ruta:string)=>Promise<Blob>;
}) {
  const {datos,mensaje,setMensaje}=useConsulta<Nota[]>(consultar,viaje+'/notas');
  const [descargando,setDescargando]=useState('');
  return <section>
    <h5>Notas emitidas</h5>
    {mensaje && <p role="alert">{mensaje}</p>}
    {datos?.length===0 && <p>Aún no hay notas emitidas.</p>}
    <TablaRegistros nombre="Notas emitidas" compacta columnas={['Folio','Nota','Estado',
      {titulo:'Fecha',detalle:true},{titulo:'Motivo',detalle:true}]}
      filas={(datos ?? []).map(n=>{
        const ruta=n.tipo==='flete' ? cobranza+'/'+n.id+'/nota' :
          viaje+(n.tipo==='compra' ? '/remisiones-compra/' : '/remision/')+encodeURIComponent(n.id)+'/pdf';
        return {id:n.tipo+':'+n.id,celdas:[n.folio,nombres[n.tipo],n.estado,n.fecha,n.motivo],
          acciones:n.archivo ? <a href={api+ruta} aria-label={'Acceder a la nota de '+nombres[n.tipo].toLowerCase()+' '+n.folio} aria-disabled={Boolean(descargando)}
            onClick={async event=>{
              event.preventDefault();
              if (descargando) return;
              setDescargando(n.id);setMensaje('');
              try { await descargarNota(obtener,ruta,n.folio+(n.tipo==='flete' ? '.txt' : '.pdf')); }
              catch { setMensaje('No se pudo descargar la nota.'); }
              finally { setDescargando(''); }
            }}>{descargando===n.id ? 'Descargando…' : 'Acceder a la nota'}</a> : 'Sin archivo histórico'};
      })} />
  </section>;
}
