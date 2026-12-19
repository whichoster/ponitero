'use client';

import { TablaRegistros } from './tabla-registros';

import { fechaLocal } from './fecha-local';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import type { FichaOperativa } from './gestion-negocio';
import { RemisionesCompra } from './remisiones-compra';
import { NotasEmitidas } from './notas-emitidas';
import type { Consulta } from './gestion-viaje';
import { PrepararRemision } from './facturacion';
import { Volver } from './volver';
import { confirmarSalida, DatosDelViaje, type DatosApertura } from './apertura';

type Fila = Record<string, string | null>;
type Expediente = {
  resumen: Omit<Fila, 'acuerdos'> & { acuerdos?: boolean | { producto: string; venta: string } };
  beneficiario: string;
  resumenGastos?: { generalesAprobados: string; porFolioAprobados: string; aprobados: string; pendientes: string; devueltos: string };
  planes?: (Fila & { escenario?: EscenarioGuardado })[];
  compras: (Fila & { version?: number; precio_pendiente?: boolean })[];
  comprasCanceladas?: Fila[];
  remisiones?: Fila[];
  gastos?: Fila[];
  permisos?: { capturarTickets: boolean; capturarGastos: boolean; revisarOperaciones: boolean };
  tarifas?: Fila[];
  sugerencias?: Fila[];
  borradoresGasto?: Fila[];
  borradoresCierre?: { borradores: Fila[]; huella: string | null };
  descarteCierre?: { borradores: Fila[]; responsable: string; fecha: string; motivo: string };
  correccionesGasto?: Fila[];
  abonos?: Fila[];
  recepcion?: Fila;
  entrega?: { folio: string; kg: string; fecha: string; datos_salida?: {
    tarifa: string; importe: string; cliente: string; producto: string; variedades: { variedad: string; kg: string }[]; comprobantes?: {id:string;folio:string;variedad:string;kg:string}[];
  } | null };
  ticketFabrica?: Fila;
};
type Campo = [nombre: string, etiqueta: string, tipo?: 'fecha' | 'decimal' | 'decimal opcional' | 'opcional' | string[]];
const fecha: Campo = ['fecha', 'Fecha', 'fecha'];
const motivo: Campo = ['motivo', 'Motivo'];
const conceptosTicket = ['corte','estiba','flete local','vaciado','pasaje'];
const importe: Campo = ['importe', 'Importe en MXN', 'decimal'];
const gastosFijos = ['corte', 'estiba'];
const gastosOpcionales = [
  ['canastos', 'Canastos'], ['escalera', 'Escalera'],
  ['flete local', 'Flete'], ['pasaje', 'Pasaje'], ['mandados', 'Mandados'],
  ['combustible propio', 'Combustible propio'], ['agua', 'Agua'], ['lonches', 'Lunch'], ['otro', 'Otros'],
];
const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const kilos = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 });

type GastoAdicional = { id: number; concepto: string; cantidad: string; tarifaUnitaria: string };

function subtotalAdicional({ cantidad, tarifaUnitaria }: GastoAdicional) {
  if (!/^[1-9][0-9]{0,8}$/.test(cantidad) || !/^[0-9]{1,9}(\.[0-9]{1,2})?$/.test(tarifaUnitaria)) return '—';
  const [pesosEnteros, decimales = ''] = tarifaUnitaria.split('.');
  const centavos = Number(pesosEnteros + decimales.padEnd(2, '0'));
  const total = centavos * Number(cantidad);
  return total > 0 && total < 100000000000000 ? pesos.format(total / 100) : '—';
}

const variedades = ['Cayena', 'MD2', 'Champaca', 'Otra'];
const camposTicket: Campo[] = [
  ['folio','Folio de compra'], ['finca','Finca'], ['variedad','Variedad',variedades],
  ['descripcion','Descripción de otra variedad','opcional'],
  ['bruto','Peso bruto de origen (kg)','decimal opcional'], ['tara','Tara de origen (kg)','decimal opcional'],
  ['descuentos','Descuentos de origen (kg)','decimal opcional'], ['kg','Peso neto impreso (kg)','decimal'],
];
const camposCompraNueva: Campo[] = [
  ...camposTicket.filter(([nombre]) => nombre !== 'finca'), ['tarifa','Precio de compra por tonelada (si ya se aprobó)','opcional'], ['reserva','Reserva pactada (MXN)','opcional'],
];

function detalleGastoUnitario(gasto: Fila) {
  if (gasto.cantidad == null || gasto.tarifa_unitaria == null) return '';
  return ' · ' + gasto.cantidad + ' × ' + pesos.format(Number(gasto.tarifa_unitaria));
}

function valoresTicket(ticket: Fila) {
  const variedad = ticket.variedad ?? '';
  return variedades.includes(variedad) ? ticket : { ...ticket, variedad: 'Otra', descripcion: variedad };
}

function netoOrigen(bruto?: string | null, tara?: string | null, descuentos?: string | null) {
  const formato = /^\d{1,9}(\.\d{1,3})?$/;
  if (!bruto || !tara || ![bruto,tara,descuentos || '0'].every(peso=>formato.test(peso))) return null;
  const gramos = (peso: string) => Math.round(Number(peso)*1000);
  return (gramos(bruto)-gramos(tara)-gramos(descuentos || '0'))/1000;
}

function DetallePesajeCompra({ ticket, muestraEstimacion }: { ticket: Fila; muestraEstimacion: boolean }) {
  return <>
    {ticket.bruto != null && <p>Pesaje de origen · Bruto {ticket.bruto} kg · Tara {ticket.tara} kg
      {' · '}Descuentos {ticket.descuentos} kg · Neto {ticket.kg} kg</p>}
    {muestraEstimacion && <p>{ticket.importe_estimado == null ? 'Sin estimación guardada' :
      `Compra estimada ${pesos.format(Number(ticket.importe_estimado))} · ${pesos.format(Number(ticket.precio_sugerido))}/t sugeridos`}</p>}
  </>;
}

function Formulario({ titulo, accion, campos, enviar, inicial, tickets, beneficiario, valoresIniciales, children, canastosViaje, panelRef, claveBorrador, fincas, sugerencias, gastosRegistrados, integrado = false, volverIntegrado, etiquetaGuardar = 'Guardar' }: {
  titulo: string; accion: string; campos: Campo[];
  enviar: (datos: object) => Promise<boolean>; inicial?: object; tickets?: Fila[]; beneficiario?: string; valoresIniciales?: Fila; children?: ReactNode; canastosViaje?: string; panelRef?: React.Ref<HTMLDetailsElement>; claveBorrador?: string; fincas?: { id: string; nombre: string; productor?: string }[]; sugerencias?: Fila[]; gastosRegistrados?: Fila[]; integrado?: boolean; volverIntegrado?: () => void; etiquetaGuardar?: string;
}) {
  const [guardando, setGuardando] = useState(false);
  const [adicionales, setAdicionales] = useState<GastoAdicional[]>([]);
  const siguienteAdicional = useRef(0);
  const [borrador, setBorrador] = useState<{ campos?: Fila; clave?: string }>(() => {
    if (!claveBorrador || typeof window === 'undefined') return {};
    try { return JSON.parse(localStorage.getItem(claveBorrador) ?? '{}'); }
    catch { return {}; }
  });
  const claveCaptura = useRef(borrador.clave);
  const precarga = { ...valoresIniciales, ...borrador.campos };
  const esPesaje = accion==='compra' || accion==='corregirCompra';
  const [netoCalculado,setNetoCalculado] = useState(()=>netoOrigen(precarga.bruto,precarga.tara,precarga.descuentos));

  const [fincaId, setFincaId] = useState<string | undefined>();
  const fincaElegida = fincas?.find(ficha => ficha.id === (fincaId ?? precarga.fincaId ??
    fincas.find(item => item.nombre === precarga.finca)?.id));
  const [ticketId, setTicketId] = useState(() => {
    const unico = tickets?.length === 1 ? tickets[0].id : undefined;
    return accion === 'gastos' && unico && gastosRegistrados?.some(gasto => gasto.ticket === unico) ? unico : '';
  });
  const ticketElegido = tickets?.find(ticket => ticket.id === ticketId);
  const gastosDeLaSeleccion = gastosRegistrados?.filter(gasto => (gasto.ticket ?? '') === ticketId) ?? [];
  const ultimoBeneficiario = gastosDeLaSeleccion.findLast(gasto => gasto.beneficiario)?.beneficiario;
  const ultimoOrigen = gastosDeLaSeleccion.findLast(gasto => gasto.origen && gasto.origen !== 'automatico')?.origen;
  const conceptosRegistrados = new Set(ticketElegido ? gastosDeLaSeleccion.map(gasto => gasto.concepto?.trim().toLowerCase()) : []);
  const conceptosBase = (ticketElegido ? conceptosTicket : gastosFijos).filter(concepto => !conceptosRegistrados.has(concepto));
  const opcionesAdicionales = gastosOpcionales.filter(([concepto]) => !conceptosRegistrados.has(concepto));
  const adicionalesDisponibles = adicionales.filter(partida => !conceptosRegistrados.has(partida.concepto));
  function tarifasSugeridas(id: string) {
    return Object.fromEntries((sugerencias ?? []).filter(item => item.ticket === id && gastosFijos.includes(item.concepto ?? ''))
      .map(item => [item.concepto!, item.tarifa ?? '']));
  }
  const [tarifas, setTarifas] = useState<Record<string, string>>(() => tarifasSugeridas(ticketId));


  function limpiarGastos() {
    setAdicionales([]);
    setTicketId('');
    setTarifas({});
  }

  function guardarBorrador(form: HTMLFormElement) {
    if (!claveBorrador) return;
    claveCaptura.current ??= crypto.randomUUID();
    try {
      localStorage.setItem(claveBorrador, JSON.stringify({
        clave:claveCaptura.current, campos:Object.fromEntries(new FormData(form)),
      }));
    } catch { /* La captura puede continuar si el almacenamiento local está deshabilitado. */ }
  }


  function actualizarAdicional(id: number, cambios: Partial<GastoAdicional>) {
    setAdicionales(previos => previos.map(partida => partida.id === id ? { ...partida, ...cambios } : partida));
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const valores = Object.fromEntries([...new FormData(form)].filter(([, value]) => value !== ''));
    const partidasFijas = conceptosBase.flatMap(concepto => {
      const valor = ticketElegido ? tarifas[concepto] : valores[concepto];
      return valor && !adicionalesDisponibles.some(partida => partida.concepto === concepto) ? [{ concepto, ...(ticketElegido ? { tarifa: valor } : { importe: valor }) }] : [];
    });
    const partidas = [...partidasFijas, ...adicionalesDisponibles.map(({ concepto, cantidad, tarifaUnitaria }) =>
      ({ concepto, cantidad, tarifaUnitaria }))];
    if (accion === 'compra') claveCaptura.current ??= crypto.randomUUID();
    guardarBorrador(form);
    setGuardando(true);
    try {
      if (await enviar({ accion, ...(accion === 'compra' && { claveCaptura:claveCaptura.current }), ...inicial, ...valores, ...(fincaElegida && { finca: fincaElegida.nombre }), ...(accion === 'gastos' && { partidas }) })) {
        form.reset();
        claveCaptura.current = undefined;
        if (claveBorrador) {
          try { localStorage.removeItem(claveBorrador); } catch { /* El formulario ya se guardó. */ }
          setBorrador({});
          for (const [nombre] of campos) {
            const campo = form.elements.namedItem(nombre);
            if (campo instanceof HTMLInputElement || campo instanceof HTMLSelectElement) {
              campo.value = nombre === 'folio' || nombre === 'kg' ? '' : valoresIniciales?.[nombre] ?? '';
            }
          }
        }
        if (accion === 'gastos' && ticketElegido) {
          setAdicionales([]);
          setTarifas({});
        } else limpiarGastos();
        if (esPesaje) setNetoCalculado(netoOrigen(valoresIniciales?.bruto,valoresIniciales?.tara,valoresIniciales?.descuentos));
        delete form.dataset.dirty;
      }
    } finally {
      setGuardando(false);
    }
  }

  function valorInicial(nombre: string, tipo: Campo[2]) {
    if (nombre === 'beneficiario') return precarga[nombre] || ultimoBeneficiario || beneficiario;
    if (tipo === 'fecha') return precarga[nombre]?.slice(0, 10) || fechaLocal();
    if (nombre === 'origen' && Array.isArray(tipo) && ultimoOrigen && tipo.includes(ultimoOrigen)) return ultimoOrigen;
    return precarga[nombre] ?? undefined;
  }

  const contenido = <form className="captura" onSubmit={guardar} onChange={event => {
      guardarBorrador(event.currentTarget);
      if (esPesaje) {
        const valores = new FormData(event.currentTarget);
        setNetoCalculado(netoOrigen(String(valores.get('bruto') ?? ''),String(valores.get('tara') ?? ''),String(valores.get('descuentos') ?? '')));
      }
    }}>
      {children}
      {fincas && <>
        <label>Finca<select name="fincaId" required value={fincaElegida?.id ?? ''}
          onChange={event => setFincaId(event.target.value)}>
          <option value="">Selecciona una finca</option>
          {fincas.map(ficha => <option key={ficha.id} value={ficha.id}>{ficha.nombre}</option>)}
        </select></label>
        {fincaElegida?.productor && <p>Productor asignado <strong>{fincaElegida.productor}</strong></p>}
        {(!fincas.length || (fincaElegida && !fincaElegida.productor)) &&
          <p>Vincula la finca con un productor activo en el catálogo para guardar el ticket.</p>}
      </>}
      {campos.map(([nombre, etiqueta, tipo]) => <label key={accion === 'gastos' ? nombre + ':' + ticketId : nombre}>{etiqueta}
        {Array.isArray(tipo) ? <select name={nombre} defaultValue={valorInicial(nombre, tipo)} required>
          {nombre === 'variedad' && <option value="">Selecciona una variedad</option>}
          {tipo.map(opcion => <option key={opcion}>{opcion}</option>)}
        </select> : <input name={nombre} placeholder={nombre === 'folio' && (accion === 'compra' || accion === 'corregirCompra') ? 'Ej. 324356' : undefined} defaultValue={valorInicial(nombre, tipo)} required={tipo !== 'opcional' && tipo !== 'decimal opcional'}
          type={tipo === 'fecha' ? 'date' : 'text'}
          inputMode={tipo === 'decimal' || tipo === 'decimal opcional' ? 'decimal' : undefined} maxLength={nombre === 'beneficiario' ? 254 : 200} />}
      </label>)}
      {esPesaje && netoCalculado != null && <p>Neto calculado <output>{netoCalculado.toLocaleString('es-MX',{maximumFractionDigits:3})} kg</output></p>}
      {accion === 'gastos' && <fieldset>
        <legend>Conceptos e importes</legend>
        <div className="captura">
          <label>Asociar gasto a<select name="ticket" value={ticketId} onChange={event => {
            const id = event.target.value;
            setAdicionales([]);
            setTicketId(id);
            setTarifas(tarifasSugeridas(id));
          }}>
            <option value="">Gasto general del viaje</option>
            {tickets?.map(ticket => <option key={ticket.id} value={ticket.id ?? ''}>
              {ticket.folio} · {ticket.finca} · {ticket.kg} kg · {ticket.peso_confirmado_en ? 'Confirmados' : 'Provisionales'}
            </option>)}
          </select></label>
          {ticketElegido && <p>Peso del ticket <strong>{Number(ticketElegido.kg).toLocaleString('es-MX')} kg</strong>
            {!ticketElegido.peso_confirmado_en && <> · Provisional. Corte y Estiba requieren peso confirmado para aprobarse.</>}
          </p>}
          {gastosDeLaSeleccion.length > 0 && <InventarioGastos
            nombre={ticketElegido ? 'Gastos guardados del folio' : 'Gastos generales guardados'}
            gastos={gastosDeLaSeleccion} ticket={ticketElegido} />}
          {conceptosBase.filter(concepto => !adicionalesDisponibles.some(partida => partida.concepto === concepto)).map(concepto => <label key={concepto + (ticketElegido ? '-tarifa' : '-importe')}>
            {concepto.charAt(0).toUpperCase() + concepto.slice(1)} {ticketElegido ? '· MXN por tonelada' : '· MXN'}
            {ticketElegido ? <>
              <input inputMode="decimal" pattern="[0-9]{1,9}([.][0-9]{1,4})?" value={tarifas[concepto] ?? ''}
                placeholder={sugerencias?.find(item => item.ticket === ticketId && item.concepto === concepto)?.tarifa ?? undefined}
                onChange={event => setTarifas({ ...tarifas, [concepto]:event.target.value })} />
              {Number(tarifas[concepto]) > 0 && <output>
                {pesos.format(Number(ticketElegido.kg) * Number(tarifas[concepto]) / 1000)}
              </output>}
            </> : <input name={concepto} inputMode="decimal" pattern="[0-9]{1,9}([.][0-9]{1,2})?" />}
          </label>)}
          <fieldset className="conceptos-adicionales">
            <legend>Conceptos adicionales</legend>
            {adicionalesDisponibles.map(partida => <div className="captura partida-adicional" key={partida.id}>
              <label>Concepto<select required value={partida.concepto} onChange={event => {
                const concepto = event.target.value;
                actualizarAdicional(partida.id, { concepto, cantidad: concepto === 'canastos' ? canastosViaje ?? '' : '', tarifaUnitaria: '' });
              }}>
                <option value="">Selecciona un concepto</option>
                {opcionesAdicionales.map(([valor, etiqueta]) => <option key={valor} value={valor}
                  disabled={adicionalesDisponibles.some(otra => otra.id !== partida.id && otra.concepto === valor)}>{etiqueta}</option>)}
              </select></label>
              <label>Cantidad<input required value={partida.cantidad} inputMode="numeric"
                pattern="[1-9][0-9]{0,8}" onChange={event => actualizarAdicional(partida.id, { cantidad: event.target.value })} /></label>
              <label>Tarifa por unidad (MXN)<input required value={partida.tarifaUnitaria} inputMode="decimal"
                pattern="[0-9]{1,9}([.][0-9]{1,2})?"
                onChange={event => actualizarAdicional(partida.id, { tarifaUnitaria: event.target.value })} /></label>
              <p>Subtotal <output>{subtotalAdicional(partida)}</output></p>
              <button type="button" className="secondary" disabled={guardando} onClick={event => {
                if (event.currentTarget.form) event.currentTarget.form.dataset.dirty = 'true';
                setAdicionales(previos => previos.filter(otra => otra.id !== partida.id));
              }}>Quitar {gastosOpcionales.find(([valor]) => valor === partida.concepto)?.[1] ?? 'concepto'}</button>
            </div>)}
            <button type="button" className="secondary" disabled={guardando || adicionalesDisponibles.length >= opcionesAdicionales.length}
              onClick={event => {
                if (event.currentTarget.form) event.currentTarget.form.dataset.dirty = 'true';
                const id = siguienteAdicional.current++;
                setAdicionales(previos => [...previos, { id, concepto: '', cantidad: '', tarifaUnitaria: '' }]);
              }}>Agregar concepto</button>
          </fieldset>
        </div>
      </fieldset>}
      {tickets && accion === 'completarBorradorGasto' && <><label>Folio de compra<select required name="ticket"
        value={ticketId} onChange={event=>setTicketId(event.target.value)}>
        <option value="">Selecciona un ticket</option>
        {tickets.map(ticket => <option key={ticket.id} value={ticket.id ?? ''}>{ticket.folio} · {ticket.finca} · {ticket.kg} kg</option>)}
      </select></label>
      {ticketElegido && <p>Importe estimado <output>{pesos.format(Number(ticketElegido.kg)*Number(valoresIniciales?.tarifa)/1000)}</output></p>}
      </>}
      <div className="acciones">
        <Volver disabled={guardando} onClick={event => {
          const form = event.currentTarget.form;
          if (!form || (form.dataset.dirty === 'true' && !confirmarSalida())) return;
          form.reset();
          limpiarGastos();
          if (esPesaje) setNetoCalculado(netoOrigen(precarga.bruto,precarga.tara,precarga.descuentos));
          delete form.dataset.dirty;
          if (integrado) volverIntegrado?.();
          else form.closest('details')?.removeAttribute('open');
        }} />
        <button disabled={guardando || Boolean(fincas && !fincaElegida?.productor)}>{guardando ? 'Guardando…' : etiquetaGuardar}</button>
      </div>
    </form>;
  return integrado ? contenido : <details className="accion" ref={panelRef}><summary onClick={event => {
    const panel = event.currentTarget.parentElement;
    if (panel?.hasAttribute('open') && panel.querySelector('[data-dirty="true"]')) event.preventDefault();
  }}>{titulo}</summary>
    {contenido}
  </details>;
}

type PartidaCompra = { productor: string; kg: string; tarifa: string; gastos: string };
type EscenarioGuardado = { partidas: PartidaCompra[]; resultado: Fila };

function ResultadoCompra({ resultado }: { resultado: Fila }) {
  return <span>{kilos.format(Number(resultado.kg_recibidos))} kg en fábrica · Costo {pesos.format(Number(resultado.costo_total))}
    {' · '}Reserva {pesos.format(Number(resultado.reserva))} · Utilidad {pesos.format(Number(resultado.utilidad))}
    {' · '}Margen {resultado.margen == null ? 'pendiente' : resultado.margen + ' %'}
    {Number(resultado.con_sugerido) > 0 && <> · {resultado.con_sugerido} {Number(resultado.con_sugerido) === 1 ? 'ticket' : 'tickets'} con precio sugerido</>}
    {Number(resultado.kg_pendientes) > 0 && <> · {kilos.format(Number(resultado.kg_pendientes))} kg pendientes</>}
  </span>;
}

function PlanCompra({ resumen, plan, registrar, guardar }: {
  resumen: Expediente['resumen'];
  plan?: NonNullable<Expediente['planes']>[number];
  registrar: (datos: object) => Promise<unknown>;
  guardar: (datos: object) => Promise<boolean>;
}) {
  const [filas, setFilas] = useState(() => (plan?.escenario?.partidas ?? []).map((partida, id) => ({ id, partida })));
  const [siguiente, setSiguiente] = useState(filas.length);
  const [resultados, setResultados] = useState<{ proveedores: string; resultado: Fila }[]>([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mes = resumen.fecha_viaje?.slice(5, 7);
  const merma = mes === '12' ? '1' : mes === '05' ? '3.75' : '';
  async function calcular(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const datos = new FormData(form);
    const valor = (nombre: string) => String(datos.get(nombre) ?? '');
    const partidas = filas.map(({ id }) => ({
      productor: valor('productor-' + id), kg: valor('kg-' + id),
      tarifa: valor('tarifa-' + id), gastos: valor('gastos-' + id),
    }));
    const captura = { kg: valor('kg'), merma: valor('merma'), gastos: valor('gastos'), partidas };
    setError('');
    setOcupado(true);
    try {
      const boton = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      if (boton?.value === 'guardar') {
        if (await guardar({ accion: 'guardarEscenario', ...captura })) delete form.dataset.dirty;
      } else {
        const { resultado } = await registrar({ accion: 'simularCompra', ...captura }) as { resultado: Fila };
        setResultados(previos => [...previos, { proveedores: partidas.map(p => p.productor).join(', '), resultado }]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo simular la compra.');
    } finally {
      setOcupado(false);
    }
  }
  return <details className="accion"><summary>Planear la compra</summary>
    <p>{resumen.kg_capturados} kg capturados · {resumen.kg_comprados} kg confirmados · {resumen.kg_pendientes ?? '—'} kg por capturar según la apertura</p>
    <form className="captura" onSubmit={calcular}>
      <label>Carga prevista en kg<input name="kg" defaultValue={plan?.kg ?? resumen.kg_previstos ?? ''} required inputMode="decimal" /></label>
      <label>Merma estimada (%)<input name="merma" defaultValue={plan?.merma ?? merma} required inputMode="decimal" /></label>
      <label>Gastos comunes (MXN)<input name="gastos" defaultValue={plan?.gastos ?? '0'} required inputMode="decimal" /></label>
      {filas.map(({ id, partida }) => <fieldset className="ancho-completo" key={id}>
        <legend>Oferta de compra</legend>
        <div className="captura">
          <label>Productor<input name={'productor-' + id} defaultValue={partida.productor} required /></label>
          <label>Kilos propuestos<input name={'kg-' + id} defaultValue={partida.kg} required inputMode="decimal" /></label>
          <label>Precio por tonelada<input name={'tarifa-' + id} defaultValue={partida.tarifa} required inputMode="decimal" /></label>
          <label>Gastos de la oferta (MXN)<input name={'gastos-' + id} defaultValue={partida.gastos} required inputMode="decimal" /></label>
          <button type="button" onClick={() => setFilas(previas => previas.filter(fila => fila.id !== id))}>Quitar oferta</button>
        </div>
      </fieldset>)}
      <div className="acciones">
        <button type="button" onClick={() => {
          setFilas(previas => [...previas, { id: siguiente, partida: { productor: '', kg: '', tarifa: '', gastos: '0' } }]);
          setSiguiente(siguiente + 1);
        }}>Agregar oferta</button>
        <button disabled={ocupado}>Simular</button>
        <button disabled={ocupado} value="guardar">Guardar estimación</button>
      </div>
    </form>
    {error && <p role="alert">{error}</p>}
    <TablaRegistros nombre="Comparación de escenarios" compacta columnas={['Proveedores']}
      filas={resultados.map(({ proveedores,resultado },i)=>({ id:i,celdas:[proveedores || 'Compras registradas'],
        contenido:<ResultadoCompra resultado={resultado} /> }))} />
  </details>;
}

const seccionesViaje = [
  ['resumen', 'Resumen'], ['compras', 'Compras'], ['gastos', 'Gastos y chofer'],
  ['entrega', 'Entrega y cierre'], ['cobranza', 'Cobranza'],
] as const;
type SeccionViaje = (typeof seccionesViaje)[number][0];

function RevisarGasto({ gasto, ticket, enviar, ajuste }: {
  gasto: Fila;
  ticket?: Fila;
  enviar: (datos: object) => Promise<boolean>;
  ajuste?: ReactNode;
}) {
  const [devolviendo, setDevolviendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const importeGasto = pesos.format(Number(gasto.importe));
  async function resolver(estado: 'aprobado' | 'devuelto', motivo?: string) {
    setOcupado(true);
    try {
      if (await enviar({ accion: 'resolverGasto', gasto: gasto.id, estado, motivo })) setDevolviendo(false);
    } finally {
      setOcupado(false);
    }
  }
  return <details className="accion">
    <summary>{gasto.estado === 'pendiente' ? 'Revisar · ' : ''}
      {gasto.concepto} · {gasto.beneficiario ?? 'Por asignar'} · {importeGasto} · {gasto.estado}
    </summary>
    <dl className="detalle-gasto">
      <div><dt>Fecha</dt><dd>{gasto.fecha?.slice(0, 10)}</dd></div>
      <div><dt>Beneficiario</dt><dd>{gasto.beneficiario ?? 'Por asignar'}</dd></div>
      <div><dt>Origen</dt><dd>{gasto.origen === 'automatico' ? 'Calculado al guardar el ticket' : gasto.origen}</dd></div>
      {ticket && <div><dt>Ticket de finca</dt><dd>{ticket.folio} · {ticket.finca} · {ticket.kg} kg vigentes</dd></div>}
      {gasto.tarifa != null && <div><dt>Tarifa por tonelada</dt><dd>{pesos.format(Number(gasto.tarifa))}</dd></div>}
      {gasto.cantidad != null && <div><dt>Cantidad y tarifa unitaria</dt>
        <dd>{gasto.cantidad} × {pesos.format(Number(gasto.tarifa_unitaria))}</dd></div>}
      {gasto.motivo && <div><dt>Motivo de la captura</dt><dd>{gasto.motivo}</dd></div>}
      {gasto.motivo_resolucion && <div><dt>Motivo de resolución</dt><dd>{gasto.motivo_resolucion}</dd></div>}
      <div><dt>Importe registrado</dt><dd>{importeGasto}</dd></div>
    </dl>
    {gasto.estado !== 'aprobado' && !gasto.beneficiario && <Formulario titulo="Asignar beneficiario"
      accion="asignarBeneficiarioGasto" enviar={enviar} inicial={{gasto:gasto.id}}
      campos={ [['beneficiario','Beneficiario']] } etiquetaGuardar="Guardar beneficiario" />}
    {gasto.requiere_revision_ticket && <p>El peso del ticket cambió desde que se capturó el gasto.</p>}
    {gasto.estado === 'pendiente' && (devolviendo ?
      <form onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const motivo = String(new FormData(form).get('motivo') ?? '').trim();
        if (motivo) void resolver('devuelto', motivo);
      }}>
        <label>Motivo de devolución<textarea name="motivo" required maxLength={200} /></label>
        <div className="acciones">
          <button type="button" className="secondary" disabled={ocupado} onClick={() => setDevolviendo(false)}>Cancelar devolución</button>
          <button disabled={ocupado}>Confirmar devolución</button>
        </div>
      </form> : <div className="acciones">
        <button type="button" disabled={ocupado} onClick={() => void resolver('aprobado')}>Aprobar</button>
        <button type="button" className="secondary" disabled={ocupado} onClick={() => setDevolviendo(true)}>Devolver</button>
      </div>)}
    {ajuste}
  </details>;
}

function RevisarLote({ gastos,enviar }: { gastos:Fila[]; enviar:(datos:object)=>Promise<boolean> }) {
  const [ocupado,setOcupado] = useState(false);
  const [seleccion,setSeleccion] = useState<string[]>([]);
  const [resultado,setResultado] = useState('aprobado');
  const elegidos = gastos.filter(gasto => seleccion.includes(gasto.id!));
  if (!gastos.length) return null;
  return <details><summary>Revisar varios gastos del viaje</summary>
    <form className="captura" onSubmit={async event => {
      event.preventDefault();
      const motivo = String(new FormData(event.currentTarget).get('motivo') ?? '').trim();
      setOcupado(true);
      try {
        if (await enviar({ accion:'resolverLoteGastos',gastos:elegidos.map(gasto=>gasto.id),estado:resultado,motivo:motivo || undefined })) setSeleccion([]);
      } finally { setOcupado(false); }
    }}>
      <fieldset><legend>Gastos pendientes</legend>
        {gastos.map(gasto => <label key={gasto.id}>
          <input type="checkbox" checked={seleccion.includes(gasto.id!)} onChange={event =>
            setSeleccion(event.target.checked ? [...seleccion,gasto.id!] : seleccion.filter(id => id !== gasto.id))} />
          {gasto.fecha} · {gasto.concepto} · {gasto.beneficiario} · {pesos.format(Number(gasto.importe))}
        </label>)}
      </fieldset>
      <p>{elegidos.length} seleccionados · {pesos.format(elegidos.reduce((total,gasto)=>total+Number(gasto.importe),0))}</p>
      <label>Resultado<select value={resultado} onChange={event => setResultado(event.target.value)}>
        <option value="aprobado">Aprobar</option><option value="devuelto">Devolver</option>
      </select></label>
      <label>Motivo<input name="motivo" maxLength={200} required={resultado === 'devuelto'} /></label>
      <button disabled={ocupado || !elegidos.length}>Confirmar revisión</button>
    </form>
  </details>;
}

function ResumenGastosViaje({ totales }: { totales: NonNullable<Expediente['resumenGastos']> }) {
  return <>
    <h5>Gastos de la operación</h5>
    <TablaRegistros nombre="Importes de gastos del viaje" compacta columnas={['Concepto',{titulo:'Importe (MXN)',numero:true}]}
      filas={[
        ['Gastos generales aprobados',totales.generalesAprobados],
        ['Gastos por folio aprobados',totales.porFolioAprobados],
        ['Total aprobado para pago',totales.aprobados],
        ['Pendientes de revisión',totales.pendientes],
        ['Devueltos para corrección',totales.devueltos],
      ].map(([etiqueta,importe])=>({id:etiqueta,celdas:[etiqueta,pesos.format(Number(importe))]}))} />
    <p>El total aprobado indica el importe autorizado. Consulta con Administración si el pago ya se realizó.</p>
  </>;
}

function InventarioGastos({ nombre, gastos, ticket }: { nombre: string; gastos: Fila[]; ticket?: Fila }) {
  if (!gastos.length) return <p>Sin gastos registrados.</p>;
  return <TablaRegistros nombre={nombre} compacta columnas={['Concepto',
    {titulo:'Beneficiario',detalle:true},{titulo:'Fecha',detalle:true},{titulo:'Cálculo',detalle:true},
    {titulo:'Importe',numero:true},'Estado']}
    filas={gastos.map(gasto=>({id:gasto.id!,celdas:[gasto.concepto,gasto.beneficiario ?? 'Por asignar',gasto.fecha?.slice(0,10),
      detalleGastoUnitario(gasto).replace(/^ · /,'') ||
        (gasto.tarifa != null ? `${pesos.format(Number(gasto.tarifa))}/t` : null),
      gasto.importe == null ? null : pesos.format(Number(gasto.importe)),
      gasto.requiere_revision_ticket ? `${gasto.estado} · Revisar cambio de peso` : gasto.estado]}))}
    total={ticket?.gastos_aprobados == null ? undefined :
      ['Total aprobado',null,null,null,pesos.format(Number(ticket.gastos_aprobados))]} />;
}

function TablaBorradoresCierre({ nombre, borradores }: { nombre: string; borradores: Fila[] }) {
  return <TablaRegistros nombre={nombre} compacta columnas={['Concepto','Beneficiario',
    {titulo:'Fecha del borrador',detalle:true},{titulo:'Tarifa por tonelada',numero:true}]}
    filas={borradores.map(borrador=>({id:borrador.id!,celdas:[borrador.concepto,borrador.beneficiario,
      borrador.fecha?.slice(0,10),pesos.format(Number(borrador.tarifa))]}))} />;
}

export function Operacion({ cargar, registrar, administra, encargados, asignado, reasignar,
  aperturaViaje, vehiculo, abrirCobranza, facturacion, claveBorrador, catalogo, notas, seccionInicial = 'resumen' }: {
  seccionInicial?: SeccionViaje;
  catalogo: FichaOperativa[];
  notas:{ viaje:string; cobranza:string; consultar:Consulta; obtener:(ruta:string)=>Promise<Blob> };
  claveBorrador: string;
  facturacion: { compras: string; token: string; cliente: string; catalogo: string; ruta: string };
  aperturaViaje: DatosApertura | null;
  vehiculo: DatosApertura;
  abrirCobranza: () => void;
  cargar: () => Promise<Expediente>;
  registrar: (datos: object) => Promise<unknown>;
  administra: boolean;
  encargados: { user_id: string; email: string }[];
  asignado: string;
  reasignar: (datos: object) => Promise<void>;
}) {
  const ticketForm = useRef<HTMLDetailsElement>(null);
  const [productorCaptura, setProductorCaptura] = useState<string | null>(null);
  const [modoGasto, setModoGasto] = useState('nuevo');

  function abrirCapturaTicket(productor: string | null) {
    setProductorCaptura(productor);
    if (ticketForm.current) ticketForm.current.open = true;
    requestAnimationFrame(() => ticketForm.current?.querySelector('select')?.focus());
  }
  const [seccion, setSeccion] = useState<SeccionViaje>(seccionInicial);
  useEffect(()=>{setSeccion(seccionInicial);},[seccionInicial]);
  const [versionNotas,setVersionNotas]=useState(0);
  const [datos, setDatos] = useState<Expediente>();
  const [mensaje, setMensaje] = useState('');
  const [reasignando, setReasignando] = useState(false);
  useEffect(() => {
    let vigente = true;
    cargar().then(resultado => { if (vigente) setDatos(resultado); }).catch(error => {
      if (vigente) setMensaje(error.message);
    });
    return () => { vigente = false; };
  }, [cargar]);

  async function enviar(nuevo: object) {
    setMensaje('');
    try {
      await registrar(nuevo);
      setDatos(await cargar());
      setMensaje('Registro guardado.');
      return true;
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'Ocurrió un error al guardar.');
      return false;
    }
  }

  const resumen = datos?.resumen;
  const cerrado = Boolean(resumen?.cerrado_en);
  const salida = datos?.entrega?.datos_salida;
  const ticketPlanta = datos?.ticketFabrica;
  const cancelado = Boolean(resumen?.cancelado_en);
  const productores = [...new Set(datos?.compras.map(ticket => ticket.productor).filter(Boolean))];
  const finca = [...new Set(datos?.compras.map(ticket => ticket.finca).filter(Boolean))];
  const folioOrigen = aperturaViaje?.folioOrigen;
  const variedadesCapturadas = [...new Set(datos?.compras.map(ticket => ticket.variedad).filter(Boolean))];
  const variedadViaje = productores.length === 1 && variedadesCapturadas.length === 1
    ? variedadesCapturadas[0] : aperturaViaje?.variedad?.trim();
  const variedad = variedades.find(opcion => opcion.toLowerCase() === variedadViaje?.toLowerCase());
  const precargaTicket = {
    productor:productores.length === 1 ? productores[0] : null,
    finca:productores.length === 1 && finca.length === 1 ? finca[0] : null,
    folio:folioOrigen && !datos?.compras.length ? folioOrigen : null,
    variedad:variedad ?? (variedadViaje && !/[,;/]|\s+y\s+/i.test(variedadViaje) ? 'Otra' : ''),
    descripcion:variedadViaje && !variedad && !/[,;/]|\s+y\s+/i.test(variedadViaje) ? variedadViaje : null,
  };
  const reasignado = Boolean(resumen?.reasignado_en || cancelado);
  const puedeCapturarTicket = Boolean(resumen?.acuerdos) && !cerrado && !reasignado &&
    (administra || datos?.permisos?.capturarTickets);
  const puedeCapturarGasto = administra || Boolean(datos?.permisos?.capturarGastos);
  const puedeRevisar = administra || Boolean(datos?.permisos?.revisarOperaciones);
  const conceptosSinBorrador = gastosFijos.filter(concepto =>
    !datos?.borradoresGasto?.some(borrador => borrador.concepto === concepto));
  const camposBorrador: Campo[] = [fecha, ['beneficiario','Beneficiario'], ['tarifa','Tarifa por tonelada (MXN)','decimal']];
  const camposGasto: Campo[] = [
    fecha, ['beneficiario','Beneficiario'],
    ['origen','Origen',administra ? ['directo','mensaje','llamada'] : ['directo']],
    cerrado ? motivo : ['motivo','Motivo de ajuste','opcional'],
  ];

  const fincasRegistradas = catalogo.filter(ficha => ficha.tipo === 'finca' && ficha.activo)
    .map(ficha => ({ id:ficha.id, nombre:ficha.nombre,
      productor:catalogo.find(item => item.tipo === 'productor' && item.activo && item.id === ficha.datos.productor)?.nombre }));

  const foliosCompra = new Map([...(datos?.compras ?? []), ...(datos?.comprasCanceladas ?? [])]
    .map(ticket => [ticket.id, ticket.folio]));
  const asociacionGasto = (gasto: Fila) => gasto.ticket
    ? foliosCompra.get(gasto.ticket) ?? 'Ticket vinculado' : 'Gasto general del viaje';

  let siguiente: { seccion: SeccionViaje; etiqueta: string } | undefined;
  if (administra && resumen?.acuerdos && !cerrado && !reasignado) {
    if (!resumen.kg_ticket || resumen.kg_correo == null || Number(resumen.kg_ticket) !== Number(resumen.kg_correo)) {
      siguiente = { seccion: 'entrega', etiqueta: 'Revisar entrega y recepción' };
    } else if (Number(resumen.gastos_pendientes) > 0 || datos?.gastos?.some(gasto => gasto.requiere_revision_ticket)) {
      siguiente = { seccion: 'gastos', etiqueta: 'Revisar gastos' };
    } else siguiente = { seccion: 'entrega', etiqueta: 'Ir al cierre' };
  }
  if (administra && cerrado && (Number(resumen?.saldo_producto ?? resumen?.venta_confirmada) > 0 ||
    Number(resumen?.saldo_flete ?? resumen?.flete_cliente) > 0)) {
    siguiente = { seccion: 'cobranza', etiqueta: 'Consultar saldos pendientes' };
  }

  return <section className="operacion">
    {mensaje && <p role="status">{mensaje}</p>}
    {!datos && !mensaje && <p>Cargando expediente…</p>}
    {datos && resumen && <>
      <h4>{cancelado ? 'Viaje cancelado' : reasignado ? 'Viaje reasignado' : cerrado ? 'Operación cerrada' : 'Operación abierta'}</h4>
      <nav className="acciones" aria-label="Secciones del viaje">
        {seccionesViaje.filter(([id]) => administra || (id !== 'entrega' && id !== 'cobranza')).map(([id, etiqueta]) =>
          <button type="button" key={id} aria-pressed={seccion === id}
            className={seccion === id ? undefined : 'secondary'} onClick={() => setSeccion(id)}>{etiqueta}</button>)}
      </nav>
      <section className="seccion-viaje" hidden={seccion !== 'resumen'}>
        <h4>Resumen</h4>
          <DatosDelViaje datos={{ ...aperturaViaje, ...Object.fromEntries(
            Object.entries(vehiculo).filter(([campo, valor]) => valor && ['chofer','placas','vehiculo','canastos','tara'].includes(campo)),
          ) }} tabla />
          <h5>Inventario de compras</h5>
          <p>{resumen.kg_capturados} kg capturados · {resumen.kg_comprados} kg confirmados · {resumen.kg_pendientes_confirmar} kg por confirmar</p>
          {!datos.compras.length && <p>Sin tickets activos.</p>}
          <TablaRegistros nombre="Inventario de compras" compacta columnas={['Folio de compra',
            {titulo:'Productor',detalle:true},{titulo:'Finca',detalle:true},{titulo:'Variedad',detalle:true},
            {titulo:'Kilos',numero:true},'Estado',{titulo:'Gastos aprobados',numero:true,detalle:true},
              ...(puedeRevisar ? [{titulo:'Compra estimada',numero:true,detalle:true}] : []),
              ...(administra ? [{titulo:'Costo por ticket',numero:true,detalle:true}] : [])]}
            filas={datos.compras.map(ticket=>({id:ticket.id!,celdas:[ticket.folio,ticket.productor,ticket.finca,ticket.variedad,
              ticket.kg,ticket.peso_confirmado_en ? 'Peso confirmado' : 'Peso pendiente',
              ticket.gastos_aprobados == null ? null : pesos.format(Number(ticket.gastos_aprobados)),
              ...(puedeRevisar ? [ticket.importe_estimado == null ? null : pesos.format(Number(ticket.importe_estimado))] : []),
              ...(administra ? [ticket.costo_ticket == null ? 'Precio de compra pendiente' : pesos.format(Number(ticket.costo_ticket))] : [])],
              etiqueta:`Gastos de ${ticket.folio}`,
              contenido:<><DetallePesajeCompra ticket={ticket} muestraEstimacion={puedeRevisar} />
                <InventarioGastos nombre={`Gastos de ${ticket.folio}`} ticket={ticket}
                  gastos={(datos.gastos ?? []).filter(gasto=>gasto.ticket===ticket.id)} /></>}))}
            total={['Total capturado',null,null,null,resumen.kg_capturados]} />
          {!!(datos.compras.length || datos.comprasCanceladas?.length) && <button type="button" className="secondary" onClick={()=>{
            setSeccion('compras');
            requestAnimationFrame(()=>{
              const historial = document.getElementById('historial-tickets');
              if (historial instanceof HTMLDetailsElement) historial.open=true;
              historial?.querySelector('summary')?.focus();
            });
          }}>Ver historial de tickets</button>}
          {datos.resumenGastos && <ResumenGastosViaje totales={datos.resumenGastos} />}
          <h5>Gastos generales del viaje</h5>
          <InventarioGastos nombre="Gastos generales del viaje" gastos={(datos.gastos ?? []).filter(gasto=>!gasto.ticket)} />
          {siguiente && <p><button type="button" onClick={() => setSeccion(siguiente.seccion)}>{siguiente.etiqueta}</button></p>}
        {administra && resumen.acuerdos && <>
          <dl className="indicadores">
            {([
              [datos.compras.some(ticket=>ticket.tarifa == null) || resumen.flete_chofer == null ? 'Costo operativo conocido' : 'Costo operativo', resumen.costo],
              ['Resultado de producto', resumen.resultado_producto],
              ['Resultado con flete', resumen.resultado_total],
            ] as const).map(([etiqueta, valor]) => <div key={etiqueta}>
              <dt>{etiqueta}</dt><dd>{valor == null ? 'Pendiente' : pesos.format(Number(valor))}</dd>
            </div>)}
          </dl>
          {resumen.kg_ticket && <p>Merma real {resumen.merma_kg == null ? 'pendiente de confirmar en origen' : `${resumen.merma_kg} kg (${resumen.merma_pct} %)`}.
            {Number(resumen.merma_kg) < 0 && ' Revisa el peso recibido.'}
            {resumen.kg_correo == null && ' Falta el correo de recepción.'}
            {resumen.kg_correo != null && Number(resumen.kg_ticket) !== Number(resumen.kg_correo) && ' El peso del correo difiere del ticket.'}</p>}
          {datos.compras.some(ticket=>ticket.tarifa == null) && <p>Hay tickets con precio de compra pendiente.</p>}
          {resumen.flete_chofer == null && <p>Falta confirmar el peso de planta para calcular el flete.</p>}
          <p>Margen de producto {resumen.margen_producto ?? '—'} % · Margen con flete {resumen.margen_total ?? '—'} %</p>
        </>}
      </section>
      <section className="seccion-viaje" hidden={seccion !== 'compras'}>
        <h4>Compras</h4>
        {!!(datos.compras.length || datos.comprasCanceladas?.length) && <details id="historial-tickets"><summary>Historial de tickets</summary>
          <TablaRegistros nombre="Historial de tickets" compacta columnas={['Folio de compra','Estado',
            { titulo:'Viaje',detalle:true },{ titulo:'Productor',detalle:true },{ titulo:'Finca',detalle:true },
            { titulo:'Variedad',detalle:true },{ titulo:'Kilos',numero:true },{ titulo:'Fecha de cancelación',detalle:true }]}
            filas={[...datos.compras,...(datos.comprasCanceladas ?? [])].map(ticket=>({ id:ticket.id!,celdas:[
              ticket.folio,ticket.cancelada_en ? 'Cancelado' : 'Activo',resumen.folio_viaje,
              ticket.productor,ticket.finca,ticket.variedad,ticket.kg,
              ticket.cancelada_en ? new Date(ticket.cancelada_en).toLocaleDateString('es-MX',{ timeZone:'America/Mexico_City' }) : null,
            ] }))} />
        </details>}
        {administra && !!datos.planes?.length && <details><summary>Historial de estimaciones</summary>
          <TablaRegistros nombre="Estimaciones guardadas" compacta columnas={[
            { titulo:'Kilos',numero:true },{ titulo:'Merma',numero:true },{ titulo:'Reserva',numero:true }]}
            filas={datos.planes.map((escenario,i)=>({ id:escenario.id ?? i,celdas:[escenario.kg,
              escenario.merma+' %',pesos.format(Number(escenario.reserva))],
              contenido:escenario.escenario && <ResultadoCompra resultado={escenario.escenario.resultado} /> }))} />
        </details>}
        {resumen.acuerdos && <>
          {administra && !cerrado && !reasignado && <PlanCompra key={datos.planes?.at(-1)?.id ?? 'inicial'} resumen={resumen} plan={datos.planes?.at(-1)}
            registrar={registrar} guardar={enviar} />}

          <p>Folio del viaje {resumen.folio_viaje} · {resumen.kg_capturados} kg capturados · {resumen.kg_comprados} kg confirmados
            · {resumen.kg_pendientes_confirmar} kg por confirmar
            {resumen.kg_pendientes != null && <> · {resumen.kg_pendientes} kg por capturar</>}
          </p>
          {puedeCapturarTicket && <Formulario titulo="Agregar ticket de productor o de báscula"
            accion="compra" enviar={enviar} panelRef={ticketForm} claveBorrador={claveBorrador}
            valoresIniciales={precargaTicket}
            fincas={productorCaptura ? fincasRegistradas.filter(ficha => ficha.productor === productorCaptura) : fincasRegistradas}
            campos={administra ? camposCompraNueva : camposTicket.filter(([nombre]) => nombre !== 'finca')}>
            {productorCaptura && <p>Compra para {productorCaptura} <button type="button" className="secondary"
              onClick={() => abrirCapturaTicket(null)}>Mostrar todas las fincas</button></p>}
            {aperturaViaje?.compraSugerida && <p>Precio sugerido de compra {pesos.format(Number(aperturaViaje.compraSugerida))}/t</p>}
          </Formulario>}
          {administra && !!(datos.remisiones?.length || datos.compras.length) && <RemisionesCompra ruta={facturacion.compras} token={facturacion.token}
            tickets={datos.compras.map(ticket => ({ id:ticket.id,folio:ticket.folio,productor:ticket.productor,kg:ticket.kg,
              peso_confirmado_en:ticket.peso_confirmado_en,tarifa:ticket.tarifa }))}
            soloLectura={reasignado} permitePago={!reasignado || resumen.revision_cancelacion==='resuelta'} />}
          {datos.remisiones?.map(remision => {
            const tickets = datos.compras.filter(ticket => ticket.productor === remision.productor);
            return <details key={remision.productor}>
              <summary>Tickets de {remision.productor}</summary>
              <p>Total {remision.kg} kg · {Number(remision.precios_pendientes) > 0
                ? 'Precio de compra pendiente' : pesos.format(Number(remision.importe))} · Reserva pactada {pesos.format(Number(remision.reserva))}</p>
              <p>Reserva sugerida {pesos.format(Number(remision.reserva_sugerida))}</p>
              {puedeCapturarTicket && remision.productor && <button type="button" className="secondary"
                onClick={() => abrirCapturaTicket(remision.productor)}>Agregar ticket a {remision.productor}</button>}
              <TablaRegistros nombre="Tickets del productor" compacta columnas={['Folio de compra',
                { titulo:'Finca',detalle:true },{ titulo:'Variedad',detalle:true },{ titulo:'Kilos',numero:true },
                'Peso',{ titulo:'Precio por t',numero:true,detalle:true },{ titulo:'Importe',numero:true },{ titulo:'Reserva',numero:true,detalle:true }]}
                filas={tickets.map(ticket=>({ id:ticket.id!,celdas:[ticket.folio,ticket.finca,ticket.variedad,ticket.kg,
                  ticket.peso_confirmado_en ? 'Confirmado' : 'Pendiente',
                  ticket.tarifa == null ? 'Pendiente de aprobación' : pesos.format(Number(ticket.tarifa)),
                  ticket.importe == null ? null : pesos.format(Number(ticket.importe)),pesos.format(Number(ticket.reserva))],
                  etiqueta:'Acciones del ticket',contenido:<>
                <DetallePesajeCompra ticket={ticket} muestraEstimacion />
                {!cerrado && !reasignado && !ticket.peso_confirmado_en && <button type="button"
                  onClick={() => void enviar({ accion: 'confirmarCompra', ticket: ticket.id, version: ticket.version })}>Confirmar peso de origen</button>}
                {!cerrado && !reasignado && ticket.tarifa == null && <Formulario titulo="Aprobar precio de compra"
                  accion="aprobarPrecioCompra" enviar={enviar} inicial={{ ticket: ticket.id, version: ticket.version }}
                  campos={ [['tarifa','Precio de compra por tonelada','decimal']] } />}
                {!cerrado && !reasignado && <Formulario key={ticket.version} titulo="Corregir ticket"
                  accion="corregirCompra" enviar={enviar} inicial={{ ticket: ticket.id, version: ticket.version }}
                  valoresIniciales={valoresTicket(ticket)} campos={[...camposTicket, motivo]} />}
                {!cerrado && !reasignado && !datos.entrega && <Formulario titulo="Eliminar compra"
                  accion="cancelarCompra" enviar={enviar} inicial={{ ticket: ticket.id }} campos={[motivo]}
                  etiquetaGuardar="Confirmar cancelación de compra" />}
                  </> }))}
                total={['Total',null,null,remision.kg,null,null,
                  Number(remision.precios_pendientes)>0 ? 'Pendiente' : pesos.format(Number(remision.importe)),
                  pesos.format(Number(remision.reserva))]} />
            </details>;
          })}
          {!administra && [...new Set(datos.compras.map(ticket => ticket.productor))].map(productor =>
            <section key={productor} aria-label={productor ?? 'Productor'}>
              <h5>{productor}</h5>
              <TablaRegistros nombre="Tickets del productor" compacta columnas={['Folio de compra',
                { titulo:'Finca',detalle:true },{ titulo:'Variedad',detalle:true },{ titulo:'Kilos',numero:true },'Peso']}
                filas={datos.compras.filter(ticket=>ticket.productor===productor).map(ticket=>({
                  id:ticket.id!,celdas:[ticket.folio,ticket.finca,ticket.variedad,ticket.kg,ticket.peso_confirmado_en ? 'Confirmado' : 'Pendiente'],
                  etiqueta:'Ver gastos y acciones',contenido:<>
                <DetallePesajeCompra ticket={ticket} muestraEstimacion={puedeRevisar} />
                <InventarioGastos nombre={`Gastos de ${ticket.folio}`} ticket={ticket}
                  gastos={(datos.gastos ?? []).filter(gasto=>gasto.ticket===ticket.id)} />
                {puedeRevisar && !cerrado && !reasignado && !ticket.peso_confirmado_en && <button type="button"
                  onClick={() => void enviar({ accion: 'confirmarCompra', ticket: ticket.id, version: ticket.version })}>
                  Confirmar peso de origen
                </button>}
                {puedeRevisar && !cerrado && !reasignado && ticket.precio_pendiente && <Formulario
                  titulo="Aprobar precio de compra" accion="aprobarPrecioCompra" enviar={enviar}
                  inicial={{ ticket: ticket.id, version: ticket.version }}
                  campos={ [['tarifa','Precio de compra por tonelada','decimal']] } />}
                {!cerrado && !reasignado && <Formulario titulo="Eliminar compra" accion="cancelarCompra"
                  enviar={enviar} inicial={{ ticket: ticket.id }} campos={[motivo]} etiquetaGuardar="Confirmar cancelación de compra" />}
                  </> }))} />
            </section>)}
        </>}
      </section>
      <section className="seccion-viaje" hidden={seccion !== 'gastos'}>
        <h4>Gastos y chofer</h4>
          {datos.resumenGastos && <ResumenGastosViaje totales={datos.resumenGastos} />}
          {administra && <p>Por pagar al chofer {resumen.por_pagar_chofer == null ? 'pendiente' : pesos.format(Number(resumen.por_pagar_chofer))}
            {Number(resumen.por_recuperar_chofer)>0 && <> · Por recuperar del chofer {pesos.format(Number(resumen.por_recuperar_chofer))}</>}</p>}
        {resumen.acuerdos && !reasignado && (administra || !cerrado) && <>
          {administra && !cerrado && <details><summary>Tarifas sugeridas por ticket</summary>
            <TablaRegistros nombre="Tarifas sugeridas" compacta columnas={['Ámbito','Referencia','Concepto',{ titulo:'Tarifa por t',numero:true }]}
              filas={(datos.tarifas ?? []).map(tarifa=>({ id:[tarifa.ambito,tarifa.referencia,tarifa.concepto].join(':'),
                celdas:[tarifa.ambito,tarifa.ambito==='viaje' ? 'Este viaje' : tarifa.referencia,tarifa.concepto,pesos.format(Number(tarifa.tarifa))] }))} />
            <Formulario titulo="Configurar tarifa" accion="tarifaGasto" enviar={enviar}
              campos={ [['ambito','Aplicar por',['viaje','finca','productor']],
                ['referencia','Nombre de la finca o productor','opcional'], ['concepto','Concepto',conceptosTicket],
                ['tarifa','Tarifa por tonelada','decimal'], motivo] } />
          </details>}
          {puedeCapturarGasto && <details className="accion"><summary>Capturar gasto</summary>
            {!cerrado && <label>Tipo de captura <select value={modoGasto} onChange={event=>setModoGasto(event.target.value)}>
              <option value="nuevo">Registrar gasto</option>
              {conceptosSinBorrador.length > 0 && <option value="borrador">Guardar borrador de Corte o Estiba</option>}
              {datos.borradoresGasto?.map(borrador=><option key={borrador.id} value={borrador.id ?? ''}>
                Continuar borrador de {borrador.concepto}
              </option>)}
            </select></label>}
            <div hidden={!cerrado && modoGasto !== 'nuevo'}>
              <Formulario titulo="Capturar gasto" integrado accion="gastos" enviar={enviar}
                beneficiario={datos.beneficiario} campos={camposGasto} tickets={datos.compras}
                sugerencias={datos.sugerencias} gastosRegistrados={datos.gastos} canastosViaje={vehiculo.canastos ?? aperturaViaje?.canastos} />
            </div>
            {!cerrado && modoGasto === 'borrador' && <Formulario titulo="Guardar borrador" integrado
              volverIntegrado={()=>setModoGasto('nuevo')} accion="guardarBorradorGasto" etiquetaGuardar="Guardar borrador"
              enviar={async entrada=>{
                if (!(await enviar(entrada))) return false;
                setModoGasto('nuevo');
                return true;
              }} beneficiario={datos.beneficiario} campos={[['concepto','Concepto',conceptosSinBorrador], ...camposBorrador]} />}
            {!cerrado && datos.borradoresGasto?.filter(borrador=>borrador.id===modoGasto).map(borrador=>
              <div key={borrador.id}>
                <Formulario titulo="Editar borrador" accion="guardarBorradorGasto" enviar={enviar}
                  inicial={{concepto:borrador.concepto}} valoresIniciales={borrador}
                  campos={camposBorrador} etiquetaGuardar="Actualizar borrador" />
                <Formulario titulo="Continuar borrador" integrado volverIntegrado={()=>setModoGasto('nuevo')}
                  accion="completarBorradorGasto" enviar={async entrada=>{
                    if (!(await enviar(entrada))) return false;
                    setModoGasto('nuevo');
                    return true;
                  }} campos={[]} tickets={datos.compras} valoresIniciales={borrador}
                  inicial={{borrador:borrador.id}} etiquetaGuardar="Enviar a revisión">
                  <p>{borrador.fecha} · {borrador.beneficiario} · {pesos.format(Number(borrador.tarifa))}/t</p>
                  {!datos.compras.length && <p>Registra un ticket en Compras para continuar este borrador.</p>}
                </Formulario>
              </div>)}
          </details>}
          {puedeRevisar && <section aria-label="Gastos capturados por participantes">
            <h5>Gastos capturados por participantes</h5>
            <RevisarLote gastos={(datos.gastos ?? []).filter(gasto => gasto.estado === 'pendiente')} enviar={enviar} />
            {!datos.gastos?.length && <p>Aún no hay gastos capturados para este viaje.</p>}
            <TablaRegistros nombre="Gastos capturados" compacta columnas={['Concepto','Asociación',{ titulo:'Beneficiario',detalle:true },
              { titulo:'Fecha',detalle:true },{ titulo:'Cálculo',detalle:true },{ titulo:'Importe',numero:true },'Estado']}
              filas={[...(datos.gastos ?? [])].sort((a,b)=>Number(b.estado==='pendiente')-Number(a.estado==='pendiente'))
                .map(gasto=>({ id:gasto.id!,celdas:[gasto.concepto, asociacionGasto(gasto), gasto.beneficiario ?? 'Por asignar',gasto.fecha?.slice(0,10),
                  detalleGastoUnitario(gasto).replace(/^ · /,''),pesos.format(Number(gasto.importe)),
                  <span className="estado-tabla" key="estado">{gasto.estado}</span>],
                  etiqueta:'Ver gasto',contenido:<RevisarGasto gasto={gasto} ticket={datos.compras.find(ticket=>ticket.id===gasto.ticket)}
                    enviar={enviar} ajuste={administra && gasto.estado !== 'pendiente' && <>
                    {!(datos.correccionesGasto ?? []).some(c => c.gasto===gasto.id && !c.decision) && <Formulario titulo="Proponer corrección"
                      accion="revision" enviar={enviar} inicial={{ gasto:gasto.id }} valoresIniciales={gasto}
                      campos={ [['estado','Estado propuesto',['aprobado','devuelto']],importe,motivo] } />}
                    {(datos.correccionesGasto ?? []).filter(c => c.gasto===gasto.id).map(c => <div key={c.id}>
                      <p>{c.decision ?? 'Corrección pendiente'} · {pesos.format(Number(c.previo_importe))} a {pesos.format(Number(c.importe_propuesto))} · {c.motivo}</p>
                      {c.motivo_resolucion && <p>{c.motivo_resolucion}</p>}
                      {!c.decision && <Formulario titulo="Resolver corrección" accion="resolverCorreccionGasto" enviar={enviar}
                        inicial={{correccion:c.id}} campos={ [['decision','Decisión',['aprobada','rechazada']],motivo] } />}
                    </div>)}
                    </>} /> }))} />
          </section>}
        </>}
        {administra && resumen.acuerdos && (!reasignado || resumen.revision_cancelacion==='resuelta') && <Formulario titulo="Abonar al flete del chofer" accion="abono" enviar={enviar}
          campos={[fecha, importe, ['referencia','Referencia']]} />}
        {(reasignado || !puedeRevisar) && !!datos.gastos?.length && <details><summary>Gastos registrados</summary>
          <TablaRegistros nombre="Gastos registrados" compacta columnas={['Concepto','Asociación',{ titulo:'Beneficiario',detalle:true },
            { titulo:'Cálculo',detalle:true },{ titulo:'Importe',numero:true },'Estado',{ titulo:'Motivo',detalle:true }]}
            filas={datos.gastos.map(gasto=>({ id:gasto.id!,celdas:[gasto.concepto, asociacionGasto(gasto), gasto.beneficiario ?? 'Por asignar',
              detalleGastoUnitario(gasto).replace(/^ · /,''),pesos.format(Number(gasto.importe)),gasto.estado,gasto.motivo_resolucion] }))} />
        </details>}
        {administra && reasignado && !!datos.abonos?.length && <details><summary>Abonos registrados</summary>
          <TablaRegistros nombre="Abonos registrados" compacta columnas={['Referencia','Fecha',{ titulo:'Importe',numero:true }]}
            filas={datos.abonos.map(abono=>({ id:abono.id!,celdas:[abono.referencia,abono.fecha?.slice(0,10),pesos.format(Number(abono.importe))] }))} />
        </details>}
      </section>
      {administra && <>
      <section className="seccion-viaje" hidden={seccion !== 'entrega'}>
        <h4>Entrega y cierre</h4>
          {seccion==='entrega' && <NotasEmitidas key={versionNotas} {...notas} />}
          <TablaRegistros nombre="Pesos del viaje" compacta columnas={['Fuente',{titulo:'Peso (kg)',numero:true}]}
            filas={[
              ['Previsto en la apertura', resumen.kg_previstos],
              ['Capturado en tickets de origen', resumen.kg_capturados],
              ['Confirmado en tickets de origen', resumen.kg_comprados],
              ['Pendiente de confirmar en origen', resumen.kg_pendientes_confirmar],
              ['Salida según remisión estimada', salida ? datos.entrega?.kg : null],
              ['Neto confirmado en planta', resumen.kg_ticket],
              ['Correo de recepción', datos.recepcion?.kg_correo],
            ].map(([fuente,kg]) => ({id:fuente!,celdas:[fuente,kg == null ? 'Pendiente' : Number(kg).toLocaleString('es-MX',{maximumFractionDigits:3})]}))} />
          {salida && datos.entrega && resumen.kg_ticket != null &&
            <p>Diferencia entre salida y planta {Number(resumen.diferencia_salida_kg).toLocaleString('es-MX')} kg</p>}

          <TablaRegistros nombre="Costo y saldos del viaje" compacta columnas={['Concepto',{titulo:'Importe (MXN)',numero:true}]}
            filas={[
              ['Compra con precio aprobado',resumen.costo_compra],
              ['Gastos operativos aprobados',resumen.gastos_aprobados],
              ['Flete total del chofer',resumen.flete_chofer],
              [datos.compras.some(ticket=>ticket.tarifa == null) || resumen.flete_chofer == null ? 'Costo operativo conocido' : 'Costo operativo',resumen.costo],
              ['Saldo documentado de productores',resumen.saldo_productor_documentado],
              ['Por pagar al chofer',resumen.por_pagar_chofer],
              ['Por recuperar del chofer',resumen.por_recuperar_chofer],
              ['Saldo documentado por cobrar de producto',resumen.saldo_producto],
              ['Saldo documentado por cobrar de flete',resumen.saldo_flete],
            ].map(([concepto,valor])=>({id:concepto!,celdas:[concepto,valor == null ? 'Pendiente' : pesos.format(Number(valor))]}))} />
          {datos.entrega && <details>
            <summary>{salida ? 'Remisión estimada' : 'Remisión histórica'} · {datos.entrega.folio}</summary>
            <p>{datos.entrega.fecha} · {datos.entrega.kg} kg {salida ? 'estimados de salida' : 'registrados'}</p>
            {salida && <>
              <p>{salida.cliente} · {salida.producto} · {pesos.format(Number(salida.tarifa))}/t</p>
              <TablaRegistros nombre="Carga de la remisión" compacta columnas={['Variedad',{ titulo:'Peso (kg)',numero:true }]}
                filas={salida.variedades.map(item=>({ id:item.variedad,celdas:[item.variedad,item.kg] }))}
                total={['Total',datos.entrega.kg]} />
              {!!salida.comprobantes?.length && <TablaRegistros nombre="Tickets de origen de la remisión" compacta
                columnas={['Folio de compra','Variedad',{titulo:'Peso (kg)',numero:true}]}
                filas={salida.comprobantes.map(ticket=>({id:ticket.id,celdas:[ticket.folio,ticket.variedad,ticket.kg]}))} />}
              <p>Importe estimado {pesos.format(Number(salida.importe))}</p>
            </>}
          </details>}
          <PrepararRemision {...facturacion} apertura={aperturaViaje} vehiculo={vehiculo}
            tarifa={typeof resumen.acuerdos === 'object' ? resumen.acuerdos?.venta ?? '' : ''}
            origen={[...new Set(datos.compras.map(ticket => ticket.finca).filter(Boolean))].join(', ')}
            kilosConfirmados={datos.compras.length > 0 && datos.compras.every(ticket => ticket.peso_confirmado_en)}
            puedePreparar={!cerrado && !reasignado && Boolean(resumen.acuerdos)}
            actualizar={async () => {setDatos(await cargar());setVersionNotas(v=>v+1);}} />
          {ticketPlanta && <p>Ticket de fábrica {ticketPlanta.folio} · {ticketPlanta.kg} kg · {
            ticketPlanta.confirmado_en ? 'Peso confirmado' : 'Pendiente de confirmar'}
          </p>}
          {salida && resumen.diferencia_salida_planta != null && <p>Diferencia entre salida y recepción {resumen.diferencia_salida_planta} kg</p>}
          {datos.recepcion && <p>Entrada SAP {datos.recepcion.sap} · {datos.recepcion.kg_correo} kg</p>}
          {!cerrado && !reasignado && <>
          {!datos.entrega && typeof resumen.acuerdos === 'object' && resumen.acuerdos && <Formulario
            titulo="Registrar precio estimado de venta" accion="precioVentaEstimado" enviar={enviar}
            valoresIniciales={{ precio: Number(resumen.acuerdos.venta) > 0 ? resumen.acuerdos.venta : null }}
            campos={ [['precio','Precio de venta estimado por tonelada','decimal'], motivo] } />}
          {(datos.entrega || ticketPlanta) && <Formulario key={ticketPlanta ? JSON.stringify(ticketPlanta) : 'registrar-ticket'}
            titulo={ticketPlanta ? 'Corregir ticket de fábrica' : 'Registrar ticket de fábrica'}
            accion="ticketFabrica" enviar={enviar} valoresIniciales={ticketPlanta} campos={[fecha,
              ['folio','Folio impreso del ticket del cliente'], ...(salida || ticketPlanta?.bruto != null || ticketPlanta?.tara != null || ticketPlanta?.descuentos != null
                ? [['bruto','Peso bruto (kg)',salida ? 'decimal' : 'decimal opcional'],
                ['tara','Tara (kg)',salida ? 'decimal' : 'decimal opcional'],
                ['descuentos','Descuentos (kg)','opcional']] as Campo[] : []),
              ['kg','Peso neto (kg)','decimal'], ...(ticketPlanta ? [motivo] : [])]} />}
          {ticketPlanta && !ticketPlanta.confirmado_en && <button type="button" onClick={() => void enviar({
            accion: 'confirmarPlanta', folio: ticketPlanta.folio, kg: ticketPlanta.kg, fecha: ticketPlanta.fecha,
          })}>Confirmar peso de planta</button>}
          {datos.entrega && ticketPlanta?.confirmado_en && <Formulario
            titulo={salida ? 'Confirmar precio de venta y recepción' : datos.recepcion ? 'Corregir correo de recepción' : 'Registrar correo de recepción'}
            accion="recepcion" enviar={enviar}
            valoresIniciales={{ ...datos.recepcion, fecha: datos.recepcion?.fecha_capturada ?? null,
              folio: datos.entrega.folio, kgCorreo: datos.recepcion?.kg_correo ?? ticketPlanta.kg,
              precio: datos.recepcion?.precio_tonelada ?? salida?.tarifa ?? null }}
            campos={[fecha, ['folio','Folio de remisión'], ['sap','Entrada SAP'], ['orden','Orden de compra'],
              ['kgCorreo','Peso del correo (kg)','decimal'],
              salida ? ['precio','Precio de venta por tonelada','decimal'] : ['venta','Importe confirmado de producto (MXN)','decimal'],
              datos.recepcion ? motivo : ['motivo','Motivo de ajuste','opcional']]} />}
          <details className="accion"><summary>Cerrar operación</summary>
            {!cerrado && !reasignado && <Formulario titulo="Cerrar" etiquetaGuardar="Confirmar cierre"
              accion="cierre" enviar={enviar}
              campos={[datos.borradoresCierre?.huella ? ['motivo','Motivo del cierre y descarte'] : motivo]}>
              {datos.borradoresCierre?.huella && <fieldset>
                <legend>Borradores de Corte y Estiba</legend>
                <TablaBorradoresCierre nombre="Borradores por descartar" borradores={datos.borradoresCierre.borradores} />
                <label><input type="checkbox" name="confirmarDescarte" required
                  key={datos.borradoresCierre.huella} value={datos.borradoresCierre.huella} />
                  Descartar estos borradores al cerrar el viaje</label>
              </fieldset>}
            </Formulario>}
            <details className="accion"><summary>Reasignar como nueva solicitud</summary>
              <form className="captura" onSubmit={async event => {
                event.preventDefault();
                const form = event.currentTarget;
                const valores = new FormData(form);
                setReasignando(true);
                setMensaje('');
                try {
                  await reasignar({ userId: valores.get('userId'), reason: valores.get('reason') });
                  delete form.dataset.dirty;
                  setDatos(await cargar());
                  setMensaje('Viaje reasignado. La solicitud está pendiente de corrección.');
                } catch (cause) {
                  setMensaje(cause instanceof Error ? cause.message : 'No se pudo reasignar el viaje.');
                } finally { setReasignando(false); }
              }}>
                <p className="ancho-completo">El expediente original quedará como referencia de solo lectura.</p>
                <label>Encargado<select name="userId" required defaultValue={encargados.some(item => item.user_id === asignado) ? asignado : ''}>
                  <option value="" disabled>Selecciona un encargado</option>
                  {encargados.map(item => <option key={item.user_id} value={item.user_id}>{item.email}</option>)}
                </select></label>
                <label>Motivo<input name="reason" minLength={3} maxLength={300} required /></label>
                <div className="acciones"><Volver disabled={reasignando} onClick={event => {
                  const form = event.currentTarget.form;
                  if (!form || !confirmarSalida()) return;
                  form.reset();
                  delete form.dataset.dirty;
                  form.closest('details')?.removeAttribute('open');
                }} /><button disabled={reasignando || !encargados.length}>Confirmar reasignación</button></div>
              </form>
            </details>
          </details>
        </>}
          {datos.descarteCierre && <details><summary>Historial de borradores descartados</summary>
            <p>{datos.descarteCierre.responsable} · {new Date(datos.descarteCierre.fecha).toLocaleString('es-MX',{
              timeZone:'America/Mexico_City',
            })}</p>
            <p>Motivo {datos.descarteCierre.motivo}</p>
            <TablaBorradoresCierre nombre="Borradores descartados" borradores={datos.descarteCierre.borradores} />
          </details>}
      </section>
      <section className="seccion-viaje" hidden={seccion !== 'cobranza'}>
        <h4>Cobranza del viaje</h4>
          <dl className="indicadores">
            {([
              ['Saldo por cobrar de piña', resumen.saldo_producto ?? resumen.venta_confirmada],
              ['Saldo por cobrar de flete', resumen.saldo_flete ?? resumen.flete_cliente],
            ] as const).map(([etiqueta, valor]) => <div key={etiqueta}>
              <dt>{etiqueta}</dt><dd>{valor == null ? 'Pendiente' : pesos.format(Number(valor))}</dd>
            </div>)}
          </dl>
          {Number(resumen.adelanto_flete_agrupado) > 0 && <p>La remisión de flete tiene un adelanto agrupado. Consulta su saldo neto en Cobranza.</p>}
          <button type="button" onClick={abrirCobranza}>Ver saldos de este viaje</button>
      </section>
      </>}
    </>}
  </section>;
}

export type { Expediente };
