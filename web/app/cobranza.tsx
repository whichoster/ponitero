'use client';

import { Excedentes } from './gestion-negocio';
import type { Consulta } from './gestion-viaje';
import { descargarNota } from './notas-emitidas';
import { TablaRegistros } from './tabla-registros';

import { fechaLocal } from './fecha-local';

import { useEffect, useState, type FormEvent } from 'react';

type Viaje = { id: string; reference: string; customer: string; producto: string; flete: string | null;
  cancelado_en?: string | null; revision_cancelacion?: string | null; factura: string | null; remision: string | null; saldo_producto: string | null; saldo_flete: string | null };
type Linea = { viaje: string; referencia: string; saldo: string; importe: string; retencion: string };
type Documento = { id: string; concepto: 'producto' | 'flete'; referencia: string; cliente: string;
  saldo: string; total: string; fecha: string; fecha_envio: string; adelanto_agrupado: string; lineas: Linea[]; ajustes?: { id:string; tipo:string; fecha:string; referencia?:string; motivo:string }[] };
type Fondo = { id: string; tipo: 'deposito' | 'adelanto'; cliente: string; referencia: string;
  saldo: string; importe: string; temporada: string | null };
type Movimiento = { id: string; fondo: string; documento: string | null; viaje: string | null;
  referencia: string; fecha: string; importe: string };
type RegistroReversible = { id:string;tipo:string;concepto:string;referencia:string;fecha:string;importe:string|null;
  origen:string;destino:string|null;responsable?:string;reverso:{fecha:string;motivo:string;referencia:string|null;responsable?:string}|null };
export type EstadoCobranza = { viajes: Viaje[]; documentos: Documento[]; fondos: Fondo[]; movimientos: Movimiento[]; historial?:RegistroReversible[] };

const secciones = [
  { id: 'saldos', etiqueta: 'Saldos por viaje' },
  { id: 'documentos', etiqueta: 'Facturas y fletes' },
  { id: 'ingresos', etiqueta: 'Depósitos y adelantos' },
  { id: 'aplicaciones', etiqueta: 'Aplicaciones y devoluciones' },
  { id: 'reversiones', etiqueta: 'Reversiones y anulaciones' },
] as const;

const moneda = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const pesos = (valor: string | null) => moneda.format(Number(valor ?? 0));
const documentoNombre = (doc: Documento) => (doc.concepto === 'producto' ? 'Factura ' : 'Remisión de flete ') + doc.referencia;
const fecha = (valor: string) => valor.slice(0, 10);

const saldoMostrado = (saldo: string | null) => Number(saldo) < 0
  ? 'A favor del cliente ' + pesos(String(-Number(saldo))) : 'Saldo ' + pesos(saldo);

function AjustarFactura({ doc,ocupado,guardar }: {
  doc:Documento; ocupado:boolean; guardar:(event:FormEvent<HTMLFormElement>, preparar:(datos:FormData)=>object)=>Promise<void>;
}) {
  const [tipo,setTipo] = useState('aclaracion');
  return <details><summary>Aclarar o corregir factura</summary>
    <form className="captura" onSubmit={event => void guardar(event,datos=>({
      accion:'ajustar',documento:doc.id,tipo,fecha:datos.get('fecha'),motivo:datos.get('motivo'),
      ...(tipo !== 'aclaracion' && { respaldo:datos.get('respaldo'),
        lineas:doc.lineas.map(linea=>({ viaje:linea.viaje,importe:datos.get('importe-'+linea.viaje),
          retencion:datos.get('retencion-'+linea.viaje) })) }),
    }))}>
      <label>Tipo<select value={tipo} onChange={event => setTipo(event.target.value)}>
        <option value="aclaracion">Aclaración</option>
        <option value="sustitucion">CFDI de reemplazo</option>
        <option value="nota_credito">Nota de crédito</option>
      </select></label>
      <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
      <label>Motivo<input name="motivo" maxLength={200} required /></label>
      {tipo !== 'aclaracion' && <>
        <label>UUID del documento de respaldo<input name="respaldo" maxLength={36} required /></label>
        {doc.lineas.map(linea => <fieldset className="captura" key={linea.viaje}>
          <legend>{linea.referencia}</legend>
          <label>Importe vigente (MXN)<input key={linea.importe} name={'importe-'+linea.viaje} inputMode="decimal" defaultValue={linea.importe} required /></label>
          <label>Retención vigente (MXN)<input key={linea.retencion} name={'retencion-'+linea.viaje} inputMode="decimal" defaultValue={linea.retencion} required /></label>
        </fieldset>)}
      </>}
      <button disabled={ocupado}>Guardar corrección</button>
    </form>
  </details>;
}

function DatosMovimiento({ referencia = 'Referencia' }: { referencia?: string }) {
  return <>
    <label>{referencia}<input name="referencia" required maxLength={200} /></label>
    <label>Fecha<input type="date" name="fecha" defaultValue={fechaLocal()} required /></label>
  </>;
}

export function Cobranza({ cargar, registrar, viajeFiltrado, limpiarFiltro,abrirHistorial,ruta,obtener,excedentes }: {
  viajeFiltrado: string;
  limpiarFiltro: () => void;
  abrirHistorial: (id: string) => void;
  excedentes: {ruta:string;consultar:Consulta};
  cargar: () => Promise<EstadoCobranza>;
  ruta:string; obtener:(ruta:string)=>Promise<Blob>;
  registrar: (datos: object) => Promise<unknown>;
}) {
  const [estado, setEstado] = useState<EstadoCobranza>();
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [seccion, setSeccion] = useState<(typeof secciones)[number]['id']>('saldos');
  const [concepto, setConcepto] = useState<'producto' | 'flete'>('producto');
  const [clienteViajes, setClienteViajes] = useState('');
  const [tipo, setTipo] = useState<'deposito' | 'adelanto'>('deposito');
  const [prevision,setPrevision] = useState<{id:string;saldos:{clave:string;concepto:string;antes:string;despues:string|null}[]}>();
  const [corregirFondo,setCorregirFondo] = useState('');
  const [revisionExcedentes, setRevisionExcedentes] = useState(0);
  const [fondoId, setFondoId] = useState('');
  const [documentoId, setDocumentoId] = useState('');

  useEffect(() => {
    let vigente = true;
    cargar().then(datos => { if (vigente) setEstado(datos); })
      .catch(error => { if (vigente) setMensaje(error.message); });
    return () => { vigente = false; };
  }, [cargar]);

  async function actualizarSaldos() {
    setEstado(await cargar());
    setPrevision(undefined);
  }

  async function mostrarError(error: unknown, alternativa: string) {
    const mensajeError = error instanceof Error ? error.message : alternativa;
    if (error instanceof Error && 'data' in error && error.data &&
        typeof error.data === 'object' && 'codigo' in error.data &&
        error.data.codigo === 'movimiento_ya_revertido') {
      setPrevision(undefined);
      try {
        await actualizarSaldos();
        setRevisionExcedentes(revision => revision + 1);
      } catch {
        setMensaje(mensajeError + ' No se pudieron actualizar los saldos. Vuelve a abrir Cobranza.');
        return;
      }
    }
    setMensaje(mensajeError);
  }

  async function guardar(event: FormEvent<HTMLFormElement>, preparar: (datos: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setMensaje('');
    setOcupado(true);
    try {
      await registrar(preparar(new FormData(form)));
      delete form.dataset.dirty;
      form.reset();
      await actualizarSaldos();
      setRevisionExcedentes(revision => revision + 1);
      setCorregirFondo('');
      setMensaje('Movimiento guardado.');
    } catch (error) {
      await mostrarError(error, 'No se pudo guardar el movimiento.');
    } finally {
      setOcupado(false);
    }
  }

  const fondo = estado?.fondos.find(item => item.id === fondoId);
  const documento = estado?.documentos.find(item => item.id === documentoId);
  const descuentoAgrupado = fondo?.tipo === 'adelanto' && documento?.concepto === 'flete';
  const clientes = [...new Set((estado?.viajes ?? []).map(viaje => viaje.customer))];
  const elegibles = (estado?.viajes ?? []).filter(v => v.customer === clienteViajes && (!v.cancelado_en || v.revision_cancelacion==='resuelta') &&
    (concepto === 'producto' ? !v.factura && Number(v.producto) > 0 : !v.remision && Number(v.flete) > 0));
  const viajesVisibles = estado?.viajes.filter(viaje => !viajeFiltrado || viaje.id === viajeFiltrado) ?? [];
  const disponibles = estado?.fondos.filter(item => Number(item.saldo) > 0) ?? [];

  return <section>
    <Excedentes {...excedentes} cambio={actualizarSaldos} revision={revisionExcedentes} />
    <h3>Cobranza</h3>
    {mensaje && <p role="status">{mensaje}</p>}
    {!estado && !mensaje && <p>Cargando saldos…</p>}
    {estado && <>
      <nav className="acciones" aria-label="Secciones de cobranza">
        {secciones.map(item => <button key={item.id} type="button" aria-pressed={seccion === item.id}
          className={seccion === item.id ? undefined : 'secondary'}
          aria-controls={'cobranza-' + item.id} onClick={() => setSeccion(item.id)}>{item.etiqueta}</button>)}
      </nav>
      <section id="cobranza-saldos" hidden={seccion !== 'saldos'} aria-labelledby="titulo-saldos">
        <h4 id="titulo-saldos">Saldos por viaje</h4>
        {viajeFiltrado && <button type="button" className="secondary" onClick={limpiarFiltro}>Ver todos los viajes</button>}
        {viajesVisibles.length === 0 && <p>Los viajes aparecen cuando se confirma su recepción.</p>}
        <TablaRegistros nombre="Saldos por viaje" compacta columnas={['Viaje',{ titulo:'Cliente',detalle:true },
          { titulo:'Piña',numero:true },{ titulo:'Flete',numero:true },'Estado']}
          filas={viajesVisibles.map(viaje=>({ id:viaje.id,celdas:[viaje.reference,viaje.customer,
            pesos(viaje.saldo_producto ?? viaje.producto)+(viaje.factura ? '' : ' por facturar'),
            pesos(viaje.saldo_flete ?? viaje.flete)+(viaje.remision || !Number(viaje.flete) ? '' : ' por solicitar'),
            viaje.cancelado_en ? viaje.revision_cancelacion==='pendiente' || viaje.revision_cancelacion==='ajuste_solicitado'
              ? 'Viaje cancelado · Movimientos suspendidos' : 'Viaje cancelado' : null],
            acciones:viaje.cancelado_en && <button type="button" className="secondary"
              onClick={()=>abrirHistorial(viaje.id)}>Abrir histórico</button> }))} />
      </section>
      <section id="cobranza-documentos" hidden={seccion !== 'documentos'} aria-labelledby="titulo-documentos">
        <h4 id="titulo-documentos">Facturas y remisiones de flete</h4>
        <details>
          <summary>Registrar factura o solicitud de flete</summary>
          <form className="captura" onSubmit={event => void guardar(event, datos => ({
            accion: 'documento', concepto, referencia: datos.get('referencia'), fecha: datos.get('fecha'),
            fechaEnvio: datos.get('fechaEnvio'), lineas: datos.getAll('viaje').map(viaje => ({
              viaje, ...(concepto === 'producto' && { retencion: datos.get('retencion-' + viaje) || '0' }),
            })),
          }))}>
            <label>Concepto<select value={concepto} onChange={event => setConcepto(event.target.value as typeof concepto)}>
              <option value="producto">Factura de piña</option><option value="flete">Remisión de flete</option>
            </select></label>
            <label>Cliente<select value={clienteViajes} onChange={event => setClienteViajes(event.target.value)} required>
              <option value="">Selecciona un cliente</option>
              {clientes.map(cliente => <option key={cliente}>{cliente}</option>)}
            </select></label>
            <DatosMovimiento referencia={concepto === 'producto' ? 'UUID de la factura' : 'Folio de la remisión de flete'} />
            <label>{concepto === 'producto' ? 'Fecha de envío' : 'Fecha de solicitud'}<input type="date" name="fechaEnvio" defaultValue={fechaLocal()} required /></label>
            <fieldset className="ancho-completo" key={concepto + ':' + clienteViajes}>
              <legend>Viajes disponibles</legend>
              {elegibles.length === 0 && <p>Selecciona un cliente con viajes disponibles para este concepto.</p>}
              {elegibles.map(viaje => <div key={viaje.id}>
                <label><input type="checkbox" name="viaje" value={viaje.id} /> {viaje.reference} · {pesos(viaje[concepto])}</label>
                {concepto === 'producto' && <label>Retención de {viaje.reference} (MXN)
                  <input name={'retencion-' + viaje.id} inputMode="decimal" />
                </label>}
              </div>)}
            </fieldset>
            <button disabled={ocupado || !elegibles.length}>Guardar documento</button>
          </form>
        </details>

        <TablaRegistros nombre="Facturas y remisiones de flete" compacta columnas={['Documento',
          { titulo:'Cliente',detalle:true },{ titulo:'Emisión',detalle:true },{ titulo:'Envío o solicitud',detalle:true },
          { titulo:'Importe',numero:true,detalle:true },{ titulo:'Saldo',numero:true }]}
          filas={estado.documentos.map(doc=>({ id:doc.id,celdas:[documentoNombre(doc),doc.cliente,fecha(doc.fecha),fecha(doc.fecha_envio),
            pesos(doc.total),saldoMostrado(doc.saldo)],contenido:<>
          {Number(doc.adelanto_agrupado) > 0 && <p>Adelanto aplicado al total de la remisión {pesos(doc.adelanto_agrupado)}</p>}
          {doc.concepto === 'flete' && <button type="button" onClick={()=>void descargarNota(obtener,ruta+'/'+doc.id+'/nota','remision-flete-'+doc.referencia+'.txt')
            .catch(()=>setMensaje('No se pudo descargar la nota de flete.'))}>
            Descargar nota de remisión
          </button>}
          <TablaRegistros nombre="Viajes del documento" compacta columnas={['Viaje',{ titulo:'Importe',numero:true },
            { titulo:'Retención',numero:true,detalle:true },{ titulo:'Saldo',numero:true }]}
            filas={doc.lineas.map(linea=>({ id:linea.viaje,celdas:[linea.referencia,pesos(linea.importe),pesos(linea.retencion),saldoMostrado(linea.saldo)] }))}
            total={['Total',pesos(doc.total),null,saldoMostrado(doc.saldo)]} />
          {doc.concepto === 'producto' && <AjustarFactura doc={doc} ocupado={ocupado} guardar={guardar} />}
          {!!doc.ajustes?.length && <details><summary>Historial de correcciones</summary>
            <TablaRegistros nombre="Correcciones de factura" compacta columnas={['Fecha','Tipo',
              { titulo:'Respaldo',detalle:true },{ titulo:'Motivo',detalle:true }]}
              filas={doc.ajustes.map(ajuste=>({ id:ajuste.id,celdas:[ajuste.fecha,ajuste.tipo.replaceAll('_',' '),ajuste.referencia,ajuste.motivo] }))} />
          </details>}
          </> }))} />
      </section>
      <section id="cobranza-ingresos" hidden={seccion !== 'ingresos'} aria-labelledby="titulo-ingresos">
        <h4 id="titulo-ingresos">Depósitos y adelantos</h4>
        <details>
          <summary>Registrar depósito o adelanto</summary>
          <form className="captura" onSubmit={event => void guardar(event, datos => ({
            accion: 'fondo', corrige:corregirFondo || undefined, tipo, cliente: datos.get('cliente'), referencia: datos.get('referencia'),
            fecha: datos.get('fecha'), importe: datos.get('importe'),
            ...(tipo === 'adelanto' && { temporada: datos.get('temporada') }),
          }))}>
            <label>Ingreso anulado que se corrige<select value={corregirFondo} onChange={e=>setCorregirFondo(e.target.value)}>
              <option value="">Ninguno</option>
              {estado.historial?.filter(r=>r.tipo==='fondo' && r.reverso && r.concepto===(tipo==='deposito' ? 'Depósito' : 'Adelanto'))
                .map(r=><option key={r.id} value={r.id}>{r.origen} · {r.referencia}</option>)}
            </select></label>
            <label>Tipo<select value={tipo} onChange={event => setTipo(event.target.value as typeof tipo)}>
              <option value="deposito">Depósito</option><option value="adelanto">Adelanto de cliente</option>
            </select></label>
            <label>Cliente<input name="cliente" required list="clientes-cobranza" maxLength={200} /></label>
            <datalist id="clientes-cobranza">{clientes.map(cliente => <option key={cliente} value={cliente} />)}</datalist>
            <DatosMovimiento />
            {tipo === 'adelanto' && <label>Temporada de origen<input name="temporada" required maxLength={200} /></label>}
            <label>Importe (MXN)<input name="importe" required inputMode="decimal" /></label>
            <button disabled={ocupado}>Registrar ingreso</button>
          </form>
        </details>

        <TablaRegistros nombre="Depósitos y adelantos registrados" compacta columnas={['Referencia','Tipo',
          { titulo:'Cliente',detalle:true },{ titulo:'Temporada',detalle:true },{ titulo:'Importe',numero:true,detalle:true },
          { titulo:'Disponible',numero:true }]}
          filas={estado.fondos.map(item=>({ id:item.id,celdas:[item.referencia,item.tipo === 'deposito' ? 'Depósito' : 'Adelanto',
            item.cliente,item.temporada,pesos(item.importe),pesos(item.saldo)],contenido:
          <TablaRegistros nombre="Movimientos del fondo" compacta columnas={['Fecha','Documento',{ titulo:'Viaje',detalle:true },
            { titulo:'Importe',numero:true }]} filas={estado.movimientos.filter(m=>m.fondo === item.id).map(mov=>{
              const doc = estado.documentos.find(d=>d.id === mov.documento);
              const viaje = doc?.lineas.find(l=>l.viaje === mov.viaje);
              return { id:mov.id,celdas:[fecha(mov.fecha),doc ? documentoNombre(doc) : 'Devolución',viaje?.referencia,pesos(mov.importe)] };
            })} />
          }))} />
      </section>
      <section id="cobranza-aplicaciones" hidden={seccion !== 'aplicaciones'} aria-labelledby="titulo-aplicaciones">
        <h4 id="titulo-aplicaciones">Aplicaciones y devoluciones</h4>
        <details>
          <summary>Aplicar un depósito o adelanto</summary>
          <form className="captura" onSubmit={event => void guardar(event, datos => ({
            accion: 'aplicar', fondo: fondoId, documento: documentoId, fecha: datos.get('fecha'),
            referencia: datos.get('referencia'), partidas: descuentoAgrupado ? [{ importe: datos.get('importe') }]
              : documento?.lineas.flatMap(linea => {
                const importe = datos.get('aplicar-' + linea.viaje);
                return importe ? [{ viaje: linea.viaje, importe }] : [];
              }),
          }))}>
            <label>Ingreso<select value={fondoId} required onChange={event => {
              setFondoId(event.target.value);
              setDocumentoId('');
            }}>
              <option value="">Selecciona un ingreso</option>
              {disponibles.map(item => <option key={item.id} value={item.id}>
                {item.tipo} · {item.referencia} · {item.cliente} · {pesos(item.saldo)}
              </option>)}
            </select></label>
            <label>Documento<select value={documentoId} required onChange={event => setDocumentoId(event.target.value)}>
              <option value="">Selecciona un documento</option>
              {estado.documentos.filter(doc => doc.cliente === fondo?.cliente && Number(doc.saldo) > 0).map(doc => <option key={doc.id} value={doc.id}>
                {documentoNombre(doc)} · {pesos(doc.saldo)}
              </option>)}
            </select></label>
            <DatosMovimiento referencia="Referencia de aplicación" />
            {documento && (descuentoAgrupado
              ? <label key={documento.id}>Adelanto aplicado al total de la remisión (MXN)<input name="importe" inputMode="decimal" required /></label>
              : <fieldset className="ancho-completo" key={documento.id}>
                <legend>Importe por viaje (MXN)</legend>
                {documento.lineas.filter(linea => Number(linea.saldo) > 0).map(linea => <label key={linea.viaje}>
                  {linea.referencia} · saldo {pesos(linea.saldo)}
                  <input name={'aplicar-' + linea.viaje} inputMode="decimal" />
                </label>)}
              </fieldset>)}
            <button disabled={ocupado || !documento || !fondo || Number(fondo.saldo) <= 0 || Number(documento.saldo) <= 0}>Aplicar al saldo</button>
          </form>
        </details>

        <details>
          <summary>Devolver adelanto</summary>
          <form className="captura" onSubmit={event => void guardar(event, datos => ({
            accion: 'devolver', fondo: datos.get('fondo'), referencia: datos.get('referencia'),
            fecha: datos.get('fecha'), importe: datos.get('importe'),
          }))}>
            <label>Adelanto<select name="fondo" required>
              <option value="">Selecciona un adelanto</option>
              {disponibles.filter(item => item.tipo === 'adelanto').map(item => <option key={item.id} value={item.id}>
                {item.cliente} · {item.temporada} · {item.referencia} · {pesos(item.saldo)}
              </option>)}
            </select></label>
            <DatosMovimiento referencia="Referencia de devolución" />
            <label>Importe (MXN)<input name="importe" required inputMode="decimal" /></label>
            <button disabled={ocupado}>Registrar devolución</button>
          </form>
        </details>
      </section>
      <section id="cobranza-reversiones" hidden={seccion !== 'reversiones'}>
        <h4>Reversiones y anulaciones</h4>
        <TablaRegistros nombre="Historial de cobranza" compacta columnas={['Movimiento','Referencia',
          {titulo:'Origen',detalle:true},{titulo:'Destino',detalle:true},{titulo:'Importe',numero:true},'Estado']}
          filas={(estado.historial ?? []).map(r=>{
            const anula=r.tipo==='fondo'||r.tipo==='documento'||r.tipo==='ajuste'&&r.concepto==='aclaracion';
            const requiereRespaldo=r.tipo==='documento'||r.concepto.startsWith('Devolución')||r.tipo==='ajuste'&&!anula;
            const efecto = r.tipo==='fondo' ? 'El disponible del ingreso se retira.'
              : r.tipo==='documento' ? 'Se retira el saldo vigente y se liberan los viajes para el documento correcto.'
              : r.tipo==='ajuste' ? 'Se restablecen los importes anteriores si la corrección cambió el saldo.'
              : r.concepto.startsWith('Devolución') ? 'El importe vuelve al disponible de origen.'
              : 'El importe vuelve al disponible de origen y se restablece el saldo del destino.';
            return {id:r.tipo+r.id,celdas:[r.concepto,r.referencia,r.origen,r.destino,
              r.importe==null ? null : pesos(r.importe),r.reverso ? anula ? 'Anulado' : 'Revertido' : 'Vigente'],
              etiqueta:r.reverso ? 'Ver resolución' : anula ? 'Anular' : 'Revertir',
              contenido:r.reverso ? <p>{r.reverso.fecha} · {r.responsable} · {r.reverso.motivo}
                {r.reverso.referencia && <> · {r.reverso.referencia}</>}</p> :
                <form className="captura" onChange={()=>setPrevision(undefined)} onSubmit={async e=>{
                  const preparar = (f:FormData)=>({accion:'revertir',tipo:r.tipo,id:r.id,
                    fecha:f.get('fecha'),motivo:f.get('motivo'),referencia:f.get('referencia') || undefined});
                  if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')!=='simular') {
                    await guardar(e,preparar);
                    return;
                  }
                  e.preventDefault();
                  setOcupado(true);
                  setMensaje('');
                  setPrevision(undefined);
                  try {
                    const resultado = await registrar({...preparar(new FormData(e.currentTarget)),simular:true}) as Pick<NonNullable<typeof prevision>,'saldos'>;
                    setPrevision({id:r.id,saldos:resultado.saldos});
                  } catch (error) {
                    await mostrarError(error, 'No se pudo consultar el efecto de la operación.');
                  } finally { setOcupado(false); }
                }}>
                  <p>{efecto}</p>
                  <label>Fecha<input name="fecha" type="date" defaultValue={fechaLocal()} required /></label>
                  <label>Motivo<input name="motivo" maxLength={200} required /></label>
                  <label>Referencia del respaldo<input name="referencia" required={requiereRespaldo} maxLength={200} /></label>
                  {prevision?.id===r.id && (prevision.saldos.length
                    ? <TablaRegistros nombre="Saldos previstos" compacta columnas={['Saldo','Actual','Después']}
                      filas={prevision.saldos.map(f=>({id:f.clave,celdas:[f.concepto,pesos(f.antes),f.despues==null ? 'Retirado' : pesos(f.despues)]}))} />
                    : <p>Los saldos se conservan.</p>)}
                  <div className="acciones">
                    <button value="simular" disabled={ocupado}>Ver efecto en saldos</button>
                    <button disabled={ocupado || prevision?.id!==r.id}>{anula ? 'Confirmar anulación' : 'Confirmar reversión'}</button>
                  </div>
                </form>};
          })} />
      </section>
    </>}
  </section>;
}
