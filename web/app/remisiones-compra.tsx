'use client';

import { TablaRegistros } from './tabla-registros';

import { useEffect, useState, type FormEvent } from 'react';
import { solicitar } from './facturacion';
import { fechaLocal } from './fecha-local';

type Pago = { id:string; fecha:string; importe:string; referencia:string; comprobante?:string; folio:string };
type Documento = { id:string; ticket:string | null; productor:string; folio:string; fecha:string; version:number; motivo?:string; total:string;
  vigente:boolean; pagado:string; por_pagar:string; por_recuperar:string; pagos:Pago[];
  datos:{ tickets:{ id:string; kg:string; importe:string; folio:string; finca:string; variedad:string }[] } };
const pesos = new Intl.NumberFormat('es-MX',{ style:'currency',currency:'MXN' });

export function RemisionesCompra({ ruta,token,tickets,soloLectura,permitePago }: {
  ruta:string; token:string;
  tickets:{ id:string | null; folio:string|null; productor:string | null; kg:string | null; peso_confirmado_en?:string | null; tarifa?:string | null }[];
  soloLectura:boolean; permitePago:boolean;
}) {
  const [documentos,setDocumentos] = useState<Documento[]>();
  const [mensaje,setMensaje] = useState('');
  const [ocupado,setOcupado] = useState(false);
  useEffect(() => {
    let vigente = true;
    solicitar<Documento[]>(ruta,token).then(datos => { if (vigente) setDocumentos(datos); })
      .catch(error => { if (vigente) setMensaje(error.message); });
    return () => { vigente = false; };
  },[ruta,token]);

  async function guardar(event: FormEvent<HTMLFormElement>, operacion: object) {
    event.preventDefault();
    const form = event.currentTarget;
    setMensaje('');
    setOcupado(true);
    try {
      await solicitar(ruta,token,{ ...Object.fromEntries([...new FormData(form)].filter(([,valor]) => valor !== '')), ...operacion });
      setDocumentos(await solicitar<Documento[]>(ruta,token));
      form.reset();
      delete form.dataset.dirty;
      setMensaje('Operación guardada.');
    } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo guardar.'); }
    finally { setOcupado(false); }
  }

  async function descargar(doc: Documento) {
    setMensaje('');
    try {
      const archivo = await solicitar<Blob>(ruta+'/'+doc.id+'/pdf',token);
      const url = URL.createObjectURL(archivo);
      const liga = document.createElement('a');
      liga.href = url;
      liga.download = doc.folio+'.pdf';
      liga.click();
      window.setTimeout(() => URL.revokeObjectURL(url),1000);
    } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo descargar el PDF.'); }
  }

  return <section>
    <h5>Remisiones de compra y pagos</h5>
    {mensaje && <p role="status">{mensaje}</p>}
    {documentos && [
      ...documentos.filter(doc=>!doc.ticket && doc.vigente).map(doc=>({
        clave:doc.id, productor:doc.productor, ticket:null, folio:doc.folio,
        compras:tickets.filter(ticket=>doc.datos.tickets.some(item=>item.id===ticket.id)),
      })),
      ...tickets.filter(ticket=>ticket.id && ticket.productor && !documentos.some(doc=>!doc.ticket && doc.vigente &&
        doc.datos.tickets.some(item=>item.id===ticket.id))).map(ticket=>({
          clave:ticket.id, productor:ticket.productor, ticket:ticket.id, folio:ticket.folio, compras:[ticket],
        })),
    ].map(({clave,productor,ticket,folio,compras}) => {
      const delProductor = documentos.filter(doc=>doc.productor===productor && doc.ticket===ticket);
      const vigente = delProductor.find(doc=>doc.vigente);
      const completa = compras.length > 0 && compras.every(ticket => ticket.peso_confirmado_en && ticket.tarifa != null);
      const kilosDistintos = vigente && (vigente.datos.tickets.length !== compras.length ||
        vigente.datos.tickets.some(emitido => !compras.some(compra => compra.id === emitido.id && Number(compra.kg) === Number(emitido.kg))));
      return <details key={clave}>
        <summary>{productor} · {vigente?.folio ?? folio}{!ticket ? ' · Agrupada histórica' : !vigente ? ' · Pendiente de emisión' : ''}</summary>
        {kilosDistintos && <p>Los kilos de compra cambiaron desde la emisión.</p>}
        {!completa && !soloLectura && <p>Confirma los kilos y aprueba el precio de todos los tickets.</p>}
        {vigente && <>
          <p>Total {pesos.format(Number(vigente.total))} · Pagado {pesos.format(Number(vigente.pagado))}
            {' · '}Por pagar {pesos.format(Number(vigente.por_pagar))} · Por recuperar {pesos.format(Number(vigente.por_recuperar))}</p>
          <TablaRegistros nombre="Pagos al productor" compacta columnas={['Fecha','Referencia',{ titulo:'Importe',numero:true },
            { titulo:'Folio',detalle:true },{ titulo:'Comprobante',detalle:true }]}
            filas={vigente.pagos.map(pago=>({ id:pago.id,celdas:[pago.fecha,pago.referencia,pesos.format(Number(pago.importe)),pago.folio,pago.comprobante] }))}
            total={['Pagado',null,pesos.format(Number(vigente.pagado))]} />
          {permitePago && Number(vigente.por_pagar) > 0 && <details><summary>Registrar pago</summary>
            <form className="captura" onSubmit={event => void guardar(event,{ accion:'pagar',productor,documento:vigente.id })}>
              <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
              <label>Importe (MXN)<input name="importe" inputMode="decimal" required /></label>
              <label>Referencia<input name="referencia" maxLength={300} required /></label>
              <label>Referencia del comprobante<input name="comprobante" maxLength={300} /></label>
              <button disabled={ocupado}>Guardar pago</button>
            </form>
          </details>}
        </>}
        {!soloLectura && completa && <details><summary>{vigente ? 'Reemplazar remisión' : 'Emitir remisión de compra'}</summary>
          <form className="captura" onSubmit={event => void guardar(event,vigente
            ? { accion:'reemplazar',productor,anterior:vigente.id } : { accion:'emitir',productor,ticket })}>
            <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
            {vigente && <label>Motivo<input name="motivo" maxLength={300} required /></label>}
            <button disabled={ocupado}>{vigente ? 'Confirmar reemplazo' : 'Emitir remisión'}</button>
          </form>
        </details>}
        <TablaRegistros nombre="Versiones de la remisión" compacta columnas={['Folio','Versión','Estado',{ titulo:'Motivo',detalle:true },
          { titulo:'Total',numero:true }]}
          filas={delProductor.map(doc=>({ id:doc.id,celdas:[doc.folio,doc.version,doc.vigente ? 'Vigente' : 'Reemplazada',doc.motivo,pesos.format(Number(doc.total))],
            acciones:<button type="button" className="secondary" onClick={()=>void descargar(doc)}>Descargar PDF</button> }))} />
      </details>;
    })}
  </section>;
}
