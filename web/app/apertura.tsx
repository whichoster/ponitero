'use client';

import { fechaLocal } from './fecha-local';

import { TablaRegistros } from './tabla-registros';
import { Volver } from './volver';
import type { FichaOperativa } from './gestion-negocio';
import { useId, useState, type FormEvent, type ReactNode } from 'react';

const campos = [
  ['folioOrigen', 'Folio del ticket (opcional)'], ['customer', 'Cliente'], ['producto', 'Producto'],
  ['variedad', 'Variedad o variedades'], ['fecha', 'Fecha', 'date'],
  ['kg', 'Kilos previstos'], ['compraSugerida', 'Precio sugerido de compra por tonelada'],
  ['chofer', 'Chofer'], ['placas', 'Placas'], ['vehiculo', 'Tipo de vehículo'],
  ['canastos', 'Cantidad de canastos (opcional)'], ['tara', 'Tara del vehículo en kg (opcional)'],
  ['fleteChofer', 'Tarifa del chofer por tonelada'], ['fleteCliente', 'Flete del cliente por tonelada (opcional)'],
] as const;

export type DatosApertura = Partial<Record<typeof campos[number][0] | 'reference' | 'venta', string>>;

export function confirmarSalida() {
  return !document.querySelector('form[data-dirty="true"]') ||
    window.confirm('Hay datos sin guardar. ¿Quieres salir y descartar la captura?');
}

export function DatosDelViaje({ datos, tabla = false }: { datos: DatosApertura; tabla?: boolean }) {
  if (tabla) return <TablaRegistros nombre="Datos del viaje" compacta columnas={['Dato','Valor']}
    filas={[['reference','Folio del viaje'], ...campos].flatMap(([nombre, etiqueta]) => {
      const valor = datos[nombre as keyof DatosApertura];
      return valor ? [{id:nombre,celdas:[etiqueta.replace(' (opcional)', ''),valor]}] : [];
    })} />;
  return <dl>{datos.reference && <div><dt>Folio del viaje</dt><dd>{datos.reference}</dd></div>}{campos.map(([nombre, etiqueta]) => datos[nombre] && <div key={nombre}>
    <dt>{etiqueta.replace(' (opcional)', '')}</dt><dd>{datos[nombre]}</dd>
  </div>)}</dl>;
}

export function Apertura({ titulo, inicial, busy, enviar, volver, folioFijo, soloVehiculo, vehiculoFijo, motivo,catalogo = [], camposExtra }: {
  titulo: string;
  inicial?: DatosApertura;
  busy: boolean;
  enviar: (event: FormEvent<HTMLFormElement>, datos: DatosApertura) => void;
  volver: () => void;
  folioFijo?: boolean;
  soloVehiculo?: boolean;
  vehiculoFijo?: boolean;
  motivo?: boolean;
  camposExtra?: ReactNode;
  catalogo?: FichaOperativa[];
}) {
  const id=useId();
  const [paso, setPaso] = useState(0);
  const [datos, setDatos] = useState<DatosApertura>(() => ({
    ...inicial,
    fecha: inicial?.fecha || fechaLocal(),
  }));
  const [dirty, setDirty] = useState(false);
  const [razon, setRazon] = useState('');
  return <form className="captura" data-dirty={dirty} onSubmit={event => {
    event.preventDefault();
    if (paso === 0 && !soloVehiculo) setPaso(1);
    else enviar(event, Object.fromEntries(Object.entries(datos).filter(([, valor]) => valor !== '')));
  }}>
    <h4>{soloVehiculo ? 'Datos del vehículo' : paso === 0 ? 'Datos del viaje' : 'Vehículo y tarifas de flete'}</h4>
    {(soloVehiculo ? campos.slice(7, 12) : paso === 0 ? campos.slice(0, 7) : campos.slice(vehiculoFijo ? 12 : 7)).map(([nombre, etiqueta, tipo]) => {
      const value = datos[nombre] ?? '';
      const actualizar = (valor: string) => {
        const ficha=nombre==='placas' ? catalogo.find(f=>f.tipo==='vehiculo' && f.nombre===valor) : undefined;
        setDatos(anterior => ({ ...anterior,[nombre]:valor,...(ficha && {
          vehiculo:ficha.datos.tipoVehiculo || anterior.vehiculo,tara:ficha.datos.tara ?? anterior.tara,
          canastos:ficha.datos.canastos ?? anterior.canastos,
        }) }));

        setDirty(true);
      };
      return <label key={nombre}>{etiqueta}
        {nombre === 'vehiculo' ? <select required value={value} onChange={event => actualizar(event.target.value)}>
          <option value="">Selecciona un tipo</option>
          {['Torton','Rabón','Camioneta','Jaula'].map(opcion => <option key={opcion}>{opcion}</option>)}
        </select> : <input list={nombre==='chofer' || nombre==='placas' ? id+nombre : undefined} type={tipo ?? 'text'} value={value} maxLength={nombre === 'folioOrigen' ? 50 : 100}
          minLength={nombre === 'customer' ? 2 : undefined}
          readOnly={folioFijo && nombre === 'customer'}
          required={nombre !== 'folioOrigen' && nombre !== 'canastos' && nombre !== 'tara' && nombre !== 'fleteCliente'}
          inputMode={nombre === 'canastos' ? 'numeric' : ['kg','compraSugerida','tara','fleteChofer','fleteCliente'].includes(nombre) ? 'decimal' : undefined}
          onChange={event => actualizar(event.target.value)} />}
        {(nombre==='chofer' || nombre==='placas') && <datalist id={id+nombre}>{catalogo
          .filter(f=>f.tipo===(nombre==='chofer' ? 'chofer' : 'vehiculo')).map(f=><option key={f.id} value={f.nombre} />)}</datalist>}
      </label>;
    })}
    {(paso === 1 || soloVehiculo) && camposExtra}
    {paso === 1 && motivo && <label>Motivo de devolución<input name="reason" minLength={3} maxLength={300}
      required value={razon} onChange={event => { setRazon(event.target.value); setDirty(true); }} /></label>}
    <div className="acciones">
      {(paso > 0 || soloVehiculo || folioFijo) && <Volver disabled={busy}
        onClick={() => paso ? setPaso(0) : confirmarSalida() && volver()} />}
      <button disabled={busy}>{paso === 0 && !soloVehiculo ? 'Continuar' : titulo}</button>
    </div>
  </form>;
}
