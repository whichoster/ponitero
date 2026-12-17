'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { TablaRegistros } from './tabla-registros';

export type NegocioPlataforma = {
  id: string;
  name: string;
  status: 'pendiente' | 'aprobado';
  titular: string | null;
  fecha: string;
  solicitudes: number;
};

const estados = { pendiente: 'Pendiente de aprobación', aprobado: 'Aprobado' };

export function NegociosPlataforma({ cargar, aprobar, abrir }: {
  cargar: () => Promise<NegocioPlataforma[]>;
  aprobar: (id: string, motivo: string) => Promise<boolean>;
  abrir: (id: string) => void;
}) {
  const [negocios, setNegocios] = useState<NegocioPlataforma[]>();
  const [estado, setEstado] = useState('');
  const [seleccion, setSeleccion] = useState<NegocioPlataforma>();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    cargar().then(filas => { if (vigente) setNegocios(filas); })
      .catch(causa => { if (vigente) setError(causa.message); });
    return () => { vigente = false; };
  }, [cargar]);

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!seleccion || ocupado) return;
    const motivo = String(new FormData(evento.currentTarget).get('motivo') ?? '').trim();
    if (motivo.length < 3) {
      setError('Escribe un motivo de al menos tres caracteres.');
      return;
    }
    setOcupado(true);
    setError('');
    setAviso('');
    try {
      const conflicto = await aprobar(seleccion.id, motivo);
      setSeleccion(undefined);
      setNegocios(await cargar());
      setAviso(conflicto ? 'El estado del negocio ya cambió. Se actualizó el listado.' : 'Negocio aprobado.');
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo guardar la aprobación.');
    } finally {
      setOcupado(false);
    }
  }

  const visibles = negocios?.filter(negocio => !estado || negocio.status === estado);
  return <section className="panel" aria-labelledby="gestion-negocios">
    <h2 id="gestion-negocios">Gestión de negocios</h2>
    <label>Filtrar por estado<select value={estado} onChange={evento => setEstado(evento.target.value)}>
      <option value="">Todos</option>
      <option value="pendiente">{estados.pendiente}</option>
      <option value="aprobado">{estados.aprobado}</option>
    </select></label>
    {error && <p role="alert">{error}</p>}
    {aviso && <p role="status">{aviso}</p>}
    {!negocios && !error && <p>Cargando negocios…</p>}
    {visibles?.length === 0 && <p>Sin negocios para este estado.</p>}
    {seleccion && <form key={seleccion.id} className="captura" onSubmit={confirmar}>
      <p>Aprobar negocio <strong>{seleccion.name}</strong></p>
      <label>Motivo<input name="motivo" required minLength={3} maxLength={300} /></label>
      <div className="acciones">
        <button disabled={ocupado}>Confirmar aprobación</button>
        <button type="button" className="secondary" disabled={ocupado} onClick={() => {
          setSeleccion(undefined);
          setError('');
        }}>Cancelar</button>
      </div>
    </form>}
    <TablaRegistros nombre="Gestión de negocios" columnas={['Negocio', { titulo:'Titular', detalle:true },
      { titulo:'Fecha de registro', detalle:true }, 'Estado', 'Solicitudes de cuenta pendientes']}
      filas={(visibles ?? []).map(negocio => ({
        id: negocio.id,
        celdas: [negocio.name, negocio.titular, negocio.fecha, estados[negocio.status],
          <Link key="solicitudes" href={'/negocios/' + negocio.id + '/empleados#solicitudes-de-cuenta'}
            aria-label={negocio.solicitudes + (negocio.solicitudes === 1 ? ' solicitud pendiente de ' : ' solicitudes pendientes de ') + negocio.name}>{negocio.solicitudes}</Link>],
        acciones: <div className="acciones">
          <button type="button" className="secondary" disabled={ocupado || !!seleccion} onClick={() => abrir(negocio.id)}>Abrir negocio</button>
          {negocio.status === 'pendiente' && <button type="button" disabled={ocupado || !!seleccion} onClick={() => {
            setSeleccion(negocio);
            setError('');
            setAviso('');
          }}>Aprobar negocio</button>}
        </div>,
      }))} />
  </section>;
}
