'use client';

import { TablaRegistros } from './tabla-registros';

import { useEffect, useState } from 'react';

type Gasto = { concepto: string; ambito?: string; beneficiario?: string; importe?: number;
  estado: string; cantidad?: number; kg?: number; tarifa?: number; tarifa_unitaria?: number };
export type Aviso = { ticket: string; creado_en: string; datos: {
  folio: string; productor: string; kg: number; reference: string; filas: Gasto[]; total: number;
} };
const pesos = new Intl.NumberFormat('es-MX',{ style:'currency',currency:'MXN' });

export function AvisosGastos({ cargar }: { cargar: () => Promise<Aviso[]> }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [mensaje, setMensaje] = useState('');
  useEffect(() => {
    let vigente = true;
    cargar().then(datos => { if (vigente) setAvisos(datos); })
      .catch(() => { if (vigente) setMensaje('No se pudieron consultar los avisos de gastos.'); });
    return () => { vigente = false; };
  }, [cargar]);

  if (!avisos.length && !mensaje) return null;
  return <section>
    <h4>Avisos de gastos a pagar</h4>
    {mensaje && <p role="status">{mensaje}</p>}
    <TablaRegistros nombre="Avisos recibidos" compacta columnas={['Folio de compra','Viaje',
      { titulo:'Productor',detalle:true },{ titulo:'Peso (kg)',numero:true,detalle:true },
      { titulo:'Fecha',detalle:true },{ titulo:'A pagar',numero:true }]}
      filas={avisos.map(({ ticket,datos,creado_en })=>({ id:ticket,celdas:[datos.folio,datos.reference,datos.productor,
        datos.kg,new Date(creado_en).toLocaleString('es-MX',{ timeZone:'America/Mexico_City' }),pesos.format(datos.total)],
        contenido:
      <TablaRegistros nombre="Gastos del aviso" compacta
        columnas={['Concepto',{ titulo:'Ámbito',detalle:true },{ titulo:'Beneficiario',detalle:true },
          { titulo:'Cálculo',detalle:true },{ titulo:'Importe',numero:true },'Estado']}
        filas={datos.filas.map((gasto,i)=>({ id:i,celdas:[gasto.concepto,gasto.ambito,gasto.beneficiario,
          gasto.cantidad != null && gasto.tarifa_unitaria != null ? gasto.cantidad+' × '+pesos.format(gasto.tarifa_unitaria) :
            gasto.kg != null && gasto.tarifa != null ? gasto.kg+' kg a '+pesos.format(gasto.tarifa)+'/t' : null,
          gasto.importe != null ? pesos.format(gasto.importe) : null,<span className="estado-tabla" key="estado">{gasto.estado}</span>] }))}
        total={['Total a pagar',null,null,null,pesos.format(datos.total)]} />
      }))} />
  </section>;
}
