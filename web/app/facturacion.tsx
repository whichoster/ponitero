'use client';

import { TablaRegistros } from './tabla-registros';

import { fechaLocal } from './fecha-local';

import { useEffect, useState } from 'react';
import type { DatosApertura } from './apertura';

const camposFiscales = [
  ['alias','Alias interno'], ['razon','Razón social'], ['rfc','RFC'], ['domicilio','Domicilio fiscal'],
  ['ciudad','Ciudad'], ['estado','Estado'], ['cp','Código postal'],
] as const;
type Fiscal = Record<typeof camposFiscales[number][0], string>;
type Ficha = { id: string; tipo: 'emisor' | 'cliente'; datos: Fiscal; activa: boolean; predeterminada: boolean };
const camposNota = [
  ['fecha','Fecha'], ['lugar','Lugar de emisión'], ['orden','Orden de compra'], ['concepto','Concepto'],
  ['identificador','Identificador del producto'], ['descripcion','Descripción'], ['vehiculo','Tipo de vehículo'],
  ['placas','Placas'], ['conductor','Conductor'], ['identificacion','Identificación del conductor'],
  ['origen','Finca de origen'], ['brix','Grados Brix'], ['tarifa','Precio estimado por tonelada (MXN)'],
] as const;
type Nota = Record<typeof camposNota[number][0] | 'anotaciones' | 'emisorId' | 'clienteId', string> &
  { emisor: Fiscal; cliente: Fiscal };
type Documento = { folio: string; tiene_pdf: boolean };
type Estado = { borrador: Nota | null; emitida: (Documento & { fiscal: Nota | null; facturada: boolean }) | null;
  cargas: { variedad: string; kg: string }[]; historial: (Documento & { reemplazo: string; motivo: string })[] };
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const fiscalVacio = { alias:'', razon:'', rfc:'', domicilio:'', ciudad:'', estado:'', cp:'' };
const mensajeDe = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';

export async function solicitar<T>(ruta: string, token: string, datos?: object): Promise<T> {
  const response = await fetch(api + ruta, {
    method: datos ? 'POST' : 'GET',
    headers: { Authorization:'Bearer ' + token, ...(datos && {'Content-Type':'application/json'}) },
    body: datos ? JSON.stringify(datos) : undefined,
  });
  if (response.headers.get('content-type')?.includes('application/pdf') && response.ok) {
    return await response.blob() as T;
  }
  const respuesta = await response.json();
  if (!response.ok) throw new Error(respuesta.message ?? 'No se pudo completar la operación.');
  return respuesta;
}

function CamposFiscales({ valores, cambiar, emisor, alias = true }: {
  valores: Fiscal; cambiar: (valores: Fiscal) => void; emisor: boolean; alias?: boolean;
}) {
  return camposFiscales.filter(([campo]) => alias || campo !== 'alias').map(([campo, etiqueta]) => <label key={campo}>
    {etiqueta}<input value={valores[campo]} maxLength={campo === 'cp' ? 5 : campo === 'rfc' ? 13 : 240}
      required={['alias','razon','domicilio','ciudad'].includes(campo) || emisor}
      onChange={event => cambiar({ ...valores, [campo]:event.target.value })} />
  </label>);
}

export function DatosFacturacion({ ruta, token }: { ruta: string; token: string }) {
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [ficha, setFicha] = useState<Omit<Ficha,'id'> & { id?: string }>();
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vigente = true;
    solicitar<Ficha[]>(ruta,token).then(items => { if (vigente) setFichas(items); })
      .catch(error => { if (vigente) setMensaje(mensajeDe(error)); });
    return () => { vigente = false; };
  }, [ruta,token]);

  return <section>
    <h4>Datos de facturación</h4>
    <div className="acciones">{(['emisor','cliente'] as const).map(tipo => <button type="button" key={tipo}
      disabled={ocupado} onClick={() => setFicha({ tipo, datos:fiscalVacio, activa:true, predeterminada:false })}>
      {tipo === 'emisor' ? 'Agregar entidad emisora' : 'Agregar cliente'}
    </button>)}</div>
    <TablaRegistros nombre="Catálogo fiscal" columnas={['Tipo','Alias',{ titulo:'Razón social',detalle:true },
      { titulo:'RFC',detalle:true },{ titulo:'Domicilio fiscal',detalle:true },'Estado']}
      filas={fichas.map(item=>({ id:item.id,celdas:[item.tipo === 'emisor' ? 'Emisor' : 'Cliente',item.datos.alias,
        item.datos.razon,item.datos.rfc,[item.datos.domicilio,item.datos.ciudad,item.datos.estado,item.datos.cp].filter(Boolean).join(', '),
        <span className="estado-tabla" key="estado">{item.predeterminada ? 'Predeterminada' : item.activa ? 'Activa' : 'Inactiva'}</span>],
        acciones:<button type="button" className="secondary" disabled={ocupado} onClick={()=>setFicha(item)}>Editar</button> }))} />
    {ficha && <form className="captura" onSubmit={async event => {
      event.preventDefault();
      setOcupado(true);
      setMensaje('');
      try {
        await solicitar(ruta,token,ficha);
        setFichas(await solicitar<Ficha[]>(ruta,token));
        setFicha(undefined);
        setMensaje('Ficha guardada.');
      } catch (error) { setMensaje(mensajeDe(error)); }
      finally { setOcupado(false); }
    }}>
      <CamposFiscales valores={ficha.datos} cambiar={datos => setFicha({ ...ficha,datos })} emisor={ficha.tipo === 'emisor'} />
      <label><input type="checkbox" checked={ficha.activa} onChange={event =>
        setFicha({ ...ficha,activa:event.target.checked,predeterminada:event.target.checked && ficha.predeterminada })} /> Activa</label>
      {ficha.tipo === 'emisor' && <label><input type="checkbox" disabled={!ficha.activa} checked={ficha.predeterminada}
        onChange={event => setFicha({ ...ficha,predeterminada:event.target.checked })} /> Emisor predeterminado</label>}
      <div className="acciones"><button disabled={ocupado}>Guardar ficha</button>
        <button type="button" className="secondary" disabled={ocupado} onClick={() => setFicha(undefined)}>Cancelar</button></div>
    </form>}
    {mensaje && <p role="status">{mensaje}</p>}
  </section>;
}

export function PrepararRemision({ ruta, catalogo, token, cliente:clienteViaje, apertura, vehiculo, tarifa, origen, kilosConfirmados, puedePreparar, actualizar }: {
  ruta: string; catalogo: string; token: string; cliente: string; apertura: DatosApertura | null; vehiculo: DatosApertura;
  tarifa: string; origen: string; kilosConfirmados: boolean; puedePreparar: boolean; actualizar: () => Promise<void>;
}) {
  const [fichas, setFichas] = useState<Ficha[]>([]);
  const [estado, setEstado] = useState<Estado>();
  const [nota, setNota] = useState<Nota>();
  const [modificando, setModificando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [pdf, setPdf] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vigente = true;
    Promise.all([solicitar<Ficha[]>(catalogo,token),solicitar<Estado>(ruta,token)])
      .then(([lista, documento]) => { if (vigente) { setFichas(lista.filter(item => item.activa)); setEstado(documento); } })
      .catch(error => { if (vigente) setMensaje(mensajeDe(error)); });
    return () => { vigente = false; };
  }, [ruta,catalogo,token]);
  useEffect(() => () => { if (pdf) URL.revokeObjectURL(pdf); }, [pdf]);

  function iniciar() {
    setMensaje('');
    setPdf('');
    if (estado?.emitida?.fiscal) {
      setNota({ ...estado.emitida.fiscal, clienteId:estado.emitida.fiscal.clienteId ?? '' });
      setModificando(true);
      return;
    }
    const emisor = fichas.find(f => f.predeterminada) ?? fichas.find(f => f.tipo === 'emisor');
    const cliente = fichas.find(f => f.tipo === 'cliente' &&
      f.datos.razon.toLowerCase() === clienteViaje.trim().toLowerCase());
    setNota(estado?.borrador ? { ...estado.borrador, fecha:estado.borrador.fecha || fechaLocal(), clienteId:estado.borrador.clienteId ?? '' } : {
      fecha:fechaLocal(), emisorId:emisor?.id ?? '', emisor:emisor?.datos ?? fiscalVacio,
      clienteId:cliente?.id ?? '', cliente:cliente?.datos ?? { ...fiscalVacio, razon:clienteViaje },
      lugar:[emisor?.datos.ciudad,emisor?.datos.estado].filter(Boolean).join(', '), orden:'',
      concepto:apertura?.producto ?? '', identificador:'', descripcion:apertura?.variedad ?? '',
      vehiculo:vehiculo.vehiculo ?? apertura?.vehiculo ?? '', placas:vehiculo.placas ?? apertura?.placas ?? '',
      conductor:vehiculo.chofer ?? apertura?.chofer ?? '', identificacion:'', origen, brix:'', tarifa, anotaciones:'',
    });
  }

  async function guardar(accion: string) {
    if (!nota) return;
    setOcupado(true);
    setMensaje('');
    try {
      const fiscal = (ficha: Fiscal) => ({ ...ficha, alias:ficha.alias || ficha.razon });
      const resultado = await solicitar<Blob | { folio?: string }>(ruta,token,{
        accion, nota:{ ...nota, emisor:fiscal(nota.emisor), cliente:fiscal(nota.cliente), clienteId:nota.clienteId || undefined },
        ...(modificando && { folioAnterior:estado?.emitida?.folio, motivo:motivo.trim() || undefined }),
      });
      if (resultado instanceof Blob) setPdf(URL.createObjectURL(resultado));
      else {
        setEstado(await solicitar<Estado>(ruta,token));
        if (resultado.folio) {
          setNota(undefined);
          setModificando(false);
          setMotivo('');
          setPdf('');
          await actualizar();
        }
        setMensaje(resultado.folio ? 'Remisión ' + resultado.folio + ' guardada.' : 'Borrador guardado.');
      }
    } catch (error) { setMensaje(mensajeDe(error)); }
    finally { setOcupado(false); }
  }

  async function consultar(documento: Documento) {
    setMensaje('');
    try {
      const archivo = await solicitar<Blob>(ruta + '/' + encodeURIComponent(documento.folio) + '/pdf',token);
      setPdf(URL.createObjectURL(archivo));
    } catch (error) { setMensaje(mensajeDe(error)); }
  }

  return <section>
    {estado?.emitida?.tiene_pdf && <button type="button" className="secondary" onClick={() => void consultar(estado.emitida!)}>Ver PDF vigente</button>}
    {estado?.emitida?.facturada && <p>La remisión respalda una factura. Las correcciones se registran en Cobranza.</p>}
    {!nota && estado && ((estado.emitida?.fiscal && !estado.emitida.facturada) || (!estado.emitida && puedePreparar)) &&
      <button type="button" onClick={iniciar}>{estado.emitida ? 'Reemplazar remisión' : 'Preparar remisión'}</button>}
    {nota && !modificando && !!estado?.cargas?.length && <TablaRegistros nombre="Kilos confirmados de salida" compacta
      columnas={['Variedad',{ titulo:'Peso confirmado (kg)',numero:true }]}
      filas={estado.cargas.map(item=>({ id:item.variedad,celdas:[item.variedad,item.kg] }))} />}
    {nota && !modificando && !kilosConfirmados && <p>Confirma los kilos de todos los tickets de origen para emitir.</p>}
    {nota && <form className="captura" onSubmit={event => {
      event.preventDefault();
      const boton = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      void guardar(boton?.value || 'vistaPrevia');
    }}>
      <label>Entidad emisora<select value={nota.emisorId} required onChange={event => {
        const ficha = fichas.find(f => f.id === event.target.value);
        setNota({ ...nota, emisorId:ficha?.id ?? '', emisor:ficha?.datos ?? fiscalVacio,
          lugar:[ficha?.datos.ciudad,ficha?.datos.estado].filter(Boolean).join(', ') });
      }}><option value="">Selecciona un emisor</option>{fichas.filter(f => f.tipo === 'emisor').map(f =>
        <option key={f.id} value={f.id}>{f.datos.alias}</option>)}</select></label>
      <label>Ficha del cliente<select value={nota.clienteId} onChange={event => {
        const ficha = fichas.find(f => f.id === event.target.value);
        setNota({ ...nota, clienteId:ficha?.id ?? '', cliente:ficha?.datos ?? { ...fiscalVacio,razon:clienteViaje } });
      }}><option value="">Datos del viaje</option>{fichas.filter(f => f.tipo === 'cliente').map(f =>
        <option key={f.id} value={f.id}>{f.datos.alias}</option>)}</select></label>
      <fieldset className="captura"><legend>Datos fiscales del vendedor</legend>
        <CamposFiscales valores={nota.emisor} cambiar={emisor => setNota({ ...nota,emisor })} emisor alias={false} /></fieldset>
      <fieldset className="captura"><legend>Datos fiscales del cliente</legend>
        <CamposFiscales valores={nota.cliente} cambiar={cliente => setNota({ ...nota,cliente })} emisor={false} alias={false} /></fieldset>
      {camposNota.map(([campo,etiqueta]) => <label key={campo}>{etiqueta}<input value={nota[campo]}
        type={campo === 'fecha' ? 'date' : 'text'} inputMode={campo === 'tarifa' ? 'decimal' : undefined}
        readOnly={modificando && campo === 'tarifa'} required={['fecha','lugar','concepto','tarifa'].includes(campo)}
        onChange={event => setNota({ ...nota,[campo]:event.target.value })} /></label>)}
      <label>Anotaciones de carga<textarea value={nota.anotaciones} maxLength={1600}
        onChange={event => setNota({ ...nota,anotaciones:event.target.value })} /></label>
      {modificando && <label>Motivo del reemplazo<input value={motivo} maxLength={300}
        onChange={event => setMotivo(event.target.value)} /></label>}
      <div className="acciones">
        {!modificando && <button value="guardar" disabled={ocupado}>Guardar borrador</button>}
        <button className="secondary" value="vistaPrevia" disabled={ocupado}>Vista previa PDF</button>
        <button value={modificando ? 'reemplazar' : 'emitir'} disabled={ocupado || (modificando ? motivo.trim().length < 3 : !kilosConfirmados)}>
          {modificando ? 'Confirmar reemplazo' : 'Emitir remisión'}</button>
        <button className="secondary" type="button" onClick={() => { setNota(undefined); setPdf(''); setModificando(false); }}>Cerrar</button>
      </div>
    </form>}
    {!!estado?.historial.length && <details><summary>Historial de remisiones</summary>
      <TablaRegistros nombre="Historial de remisiones" compacta columnas={['Folio','Reemplazada por',{ titulo:'Motivo',detalle:true }]}
        filas={estado.historial.map(doc=>({ id:doc.folio,celdas:[doc.folio,doc.reemplazo,doc.motivo],
          acciones:doc.tiene_pdf && <button type="button" className="secondary" onClick={()=>void consultar(doc)}>Ver PDF</button> }))} />
    </details>}
    {pdf && <><p><a href={pdf} download="remision.pdf">Descargar PDF</a></p>
      <iframe title="PDF de la remisión" src={pdf} style={{ width:'100%', height:'65vh', border:0 }} /></>}
    {mensaje && <p role="status">{mensaje}</p>}
  </section>;
}
