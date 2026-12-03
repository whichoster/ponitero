'use client';

import { Fragment, useState, type ReactNode } from 'react';

type Columna = { titulo:string; numero?:boolean; detalle?:boolean };
type FilaTabla = { id:string | number; celdas:ReactNode[]; acciones?:ReactNode; contenido?:ReactNode; etiqueta?:string; controlId?:string };

export function TablaRegistros({ nombre,columnas,filas,compacta,total }: {
  nombre:string; columnas:(string | Columna)[]; filas:FilaTabla[]; compacta?:boolean; total?:ReactNode[];
}) {
  const [abiertas,setAbiertas] = useState<(string | number)[]>([]);
  if (!filas.length) return null;
  const definiciones = columnas.map(c => typeof c === 'string' ? { titulo:c } : c);
  const hayDetalle = definiciones.some(c=>c.detalle);
  const hayAcciones = filas.some(f=>Boolean(f.acciones || f.contenido));
  return <div className="tabla-desplazable" role="region" aria-label={nombre} tabIndex={0}>
    <table className={'tabla-registros'+(compacta ? ' tabla-compacta' : '')} aria-label={nombre}>
      <thead><tr>{definiciones.map(c=><th key={c.titulo} scope="col"
        className={[c.numero && 'numero',c.detalle && 'columna-secundaria'].filter(Boolean).join(' ')}>{c.titulo}</th>)}
        {(hayDetalle || hayAcciones) && <th scope="col" className={hayAcciones ? '' : 'solo-movil'}>Detalle</th>}
      </tr></thead>
      <tbody>{filas.map(fila=><Fragment key={fila.id}><tr>
        {definiciones.map((c,i)=><td key={c.titulo}
          className={[c.numero && 'numero',c.detalle && 'columna-secundaria'].filter(Boolean).join(' ')}>{fila.celdas[i] ?? '—'}</td>)}
        {(hayDetalle || hayAcciones) && <td className={hayAcciones ? '' : 'solo-movil'}>
          {hayDetalle && <details className="solo-movil detalle-tabla"><summary>Ver datos</summary>
            <dl>{definiciones.map((c,i)=>c.detalle && <div key={c.titulo}><dt>{c.titulo}</dt><dd>{fila.celdas[i] ?? '—'}</dd></div>)}</dl>
          </details>}
          {fila.acciones}
          {fila.contenido && <button type="button" className="secondary" id={fila.controlId} aria-expanded={abiertas.includes(fila.id)}
            onClick={()=>setAbiertas(ids=>ids.includes(fila.id) ? ids.filter(id=>id!==fila.id) : [...ids,fila.id])}>
            {fila.etiqueta ?? 'Abrir detalle'}
          </button>}
        </td>}
      </tr>
        {fila.contenido && <tr className="detalle-fila" hidden={!abiertas.includes(fila.id)}>
          <td colSpan={definiciones.length+1}>{fila.contenido}</td>
        </tr>}
      </Fragment>)}</tbody>
      {total && <tfoot><tr>{definiciones.map((c,i)=><td key={c.titulo}
        className={[c.numero && 'numero',c.detalle && 'columna-secundaria'].filter(Boolean).join(' ')}>{total[i]}</td>)}
        {(hayDetalle || hayAcciones) && <td className={hayAcciones ? '' : 'solo-movil'} />}</tr></tfoot>}
    </table>
  </div>;
}
