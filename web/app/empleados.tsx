'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { confirmarSalida } from './apertura';
import { Volver } from './volver';
import { TablaRegistros } from './tabla-registros';

type Empleado = { user_id: string; email: string; nombre: string | null; alias: string | null; negocio: string; rol_solicitado: string | null; role: string; rol_efectivo: string; can_manage_workers: boolean;
  can_edit: boolean; can_remove: boolean; solicitar_viajes: boolean; capturar_tickets: boolean;
  capturar_gastos: boolean; revisar_operaciones: boolean };
type Pagina = { members: Empleado[]; total: number; page: number; superAdmin: boolean; canAdd: boolean; canAddAdmin: boolean; titularActual: string | null };
type Solicitud = { usuario: string; nombre: string; alias: string; email: string; rol: string;
  creada_en: string; confirmado: boolean; puede_resolver: boolean };
type Edicion = { tipo: 'alta' } | { tipo: 'editar'; empleado: Empleado };
type Modal = { tipo: 'baja'; empleados: Empleado[] }
  | { tipo: 'solicitud'; solicitud: Solicitud } | { tipo: 'titularidad'; destino?: Empleado };

export function Empleados({ nombre, consultar, volver }: {
  nombre: string;
  consultar: <T>(sufijo: string, method?: string, body?: object) => Promise<T>;
  volver: () => void;
}) {
  const [pagina, setPagina] = useState<Pagina>();
  const [seleccion, setSeleccion] = useState<Record<string, Empleado>>({});
  const [modal, setModal] = useState<Modal>();
  const [edicion, setEdicion] = useState<Edicion>();
  const [rol, setRol] = useState('');
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>();
  const [resolucion, setResolucion] = useState<'aprobar' | 'rechazar'>('aprobar');
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [errorModal, setErrorModal] = useState('');
  const [busy, setBusy] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  const cargar = useCallback((numero: number) => consultar<Pagina>('?page=' + numero), [consultar]);
  useEffect(() => {
    let vigente = true;
    cargar(1).then(resultado => { if (vigente) setPagina(resultado); }).catch(causa => {
      if (vigente) setError(causa.message);
    });
    if (window.location.hash === '#solicitudes-de-cuenta') {
      consultar<Solicitud[]>('/solicitudes').then(resultado => {
        if (vigente) setSolicitudes(resultado);
      }).catch(causa => {
        if (vigente) setError(causa.message);
      });
    }
    return () => { vigente = false; };
  }, [cargar, consultar]);

  function abrir(accion: Modal) {
    setErrorModal('');
    if (accion.tipo === 'solicitud') setResolucion(accion.solicitud.confirmado ? 'aprobar' : 'rechazar');
    setModal(accion);
    dialogo.current?.showModal();
  }

  function cerrar() {
    if (busy || !confirmarSalida()) return;
    dialogo.current?.close();
    setModal(undefined);
  }

  function editarFila(accion: Edicion) {
    setRol(accion.tipo === 'editar' ? accion.empleado.role : '');
    setError('');
    setErrorModal('');
    setEdicion(accion);
  }

  async function cambiarPagina(numero: number) {
    setBusy(true);
    setError('');
    try {
      setPagina(await cargar(numero));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cargar la página.');
    } finally {
      setBusy(false);
    }
  }

  async function verSolicitudes() {
    setBusy(true);
    setError('');
    try {
      setSolicitudes(await consultar<Solicitud[]>('/solicitudes'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar las solicitudes.');
    } finally {
      setBusy(false);
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const accion = modal ?? edicion;
    if (!accion || !pagina || busy) return;
    const form = event.currentTarget;
    const datos = new FormData(form);
    const reason = datos.get('reason');
    setBusy(true);
    setErrorModal('');
    try {
      setAviso('');
      if (accion.tipo === 'solicitud') {
        await consultar('/solicitudes/' + accion.solicitud.usuario, 'POST',
          { accion: resolucion, ...(resolucion === 'rechazar' && { motivo: reason }) });
        setSolicitudes(await consultar<Solicitud[]>('/solicitudes'));
      } else if (accion.tipo === 'titularidad') {
        await consultar('/transferir-titularidad', 'POST', { email: accion.destino?.email ?? datos.get('email'), reason, confirm: datos.has('confirm') });
      } else if (accion.tipo === 'alta') {
        await consultar('', 'POST', { email: datos.get('email'), role: rol, canManageWorkers: datos.has('permiso'), reason });
      } else if (accion.tipo === 'editar') {
        if (!pagina?.superAdmin && accion.empleado.role === 'administrador') {
          await consultar('/' + accion.empleado.user_id, 'PATCH', { canManageWorkers: datos.has('permiso'), reason });
        } else {
          const resultado = await consultar<{ porRevisar: { reference: string }[] }>('/' + accion.empleado.user_id + '/operativo', 'PATCH', {
            role: rol, reason, canManageWorkers: datos.has('permiso'),
            solicitarViajes: rol === 'administrador' ? accion.empleado.solicitar_viajes : datos.has('solicitarViajes'),
            capturarTickets: rol === 'administrador' ? accion.empleado.capturar_tickets : datos.has('capturarTickets'),
            capturarGastos: rol === 'administrador' ? accion.empleado.capturar_gastos : datos.has('capturarGastos'), revisarOperaciones: rol === 'encargado' && datos.has('revisarOperaciones'),
          });
          if (resultado.porRevisar.length) setAviso('Revisa la supervisión de los viajes: ' +
            resultado.porRevisar.map(viaje => viaje.reference).join(', '));
        }
      } else {
        const ids = accion.empleados.map(empleado => empleado.user_id);
        if (ids.length === 1) await consultar('/' + ids[0], 'DELETE', { reason });
        else await consultar('/bulk-removal', 'POST', { userIds: ids, reason });
        setSeleccion(anterior => Object.fromEntries(Object.entries(anterior).filter(([id]) => !ids.includes(id))));
      }
      delete form.dataset.dirty;
      dialogo.current?.close();
      setModal(undefined);
      setEdicion(undefined);
      await cambiarPagina(pagina.page);
    } catch (cause) {
      (modal ? setErrorModal : setError)(cause instanceof Error ? cause.message : 'No se pudo completar el cambio.');
    } finally {
      setBusy(false);
    }
  }

  const elegibles = pagina?.members.filter(item => item.can_remove) ?? [];
  const todos = elegibles.length > 0 && elegibles.every(item => seleccion[item.user_id]);
  const seleccionados = Object.values(seleccion);
  function marcar(empleados: Empleado[], checked: boolean) {
    setSeleccion(anterior => {
      const siguiente = { ...anterior };
      for (const empleado of empleados) {
        if (checked) siguiente[empleado.user_id] = empleado;
        else delete siguiente[empleado.user_id];
      }
      return siguiente;
    });
  }

  return <section className="panel empleados">
    <div className="encabezado-negocio"><Volver etiqueta="Volver al negocio" disabled={busy} onClick={volver} /><h1>Empleados</h1></div>
    <p>{nombre}</p>
    <nav className="acciones" aria-label="Accesos del negocio">
      {pagina && <button type="button" className="secondary" disabled={busy || Boolean(edicion)} aria-pressed={Boolean(solicitudes)}
        onClick={() => solicitudes ? setSolicitudes(undefined) : void verSolicitudes()}>
        Solicitudes pendientes de crear cuenta
      </button>}
    </nav>
    {aviso && <p role="status">{aviso}</p>}
    {solicitudes && <section>
      <h2>Solicitudes pendientes</h2>
      {!solicitudes.length && <p>Sin solicitudes pendientes.</p>}
      <TablaRegistros nombre="Solicitudes pendientes" columnas={['Nombre',{ titulo:'Alias',detalle:true },
        { titulo:'Correo',detalle:true },'Rol',{ titulo:'Fecha',detalle:true },{ titulo:'Confirmación',detalle:true }]}
        filas={solicitudes.map(item => ({ id:item.usuario,celdas:[item.nombre,item.alias,item.email,item.rol,
          new Date(item.creada_en).toLocaleDateString('es-MX'),item.confirmado ? 'Correo confirmado' : 'Correo pendiente de confirmar'],
          acciones:item.puede_resolver && <button type="button" disabled={busy}
            onClick={() => abrir({ tipo:'solicitud',solicitud:item })}>Revisar solicitud</button> }))} />
    </section>}
    {error && <p role="alert" className="error">{error}</p>}
    {pagina && !solicitudes && <>
      <div className="acciones">
        {pagina.superAdmin && <button type="button" className="secondary" disabled={busy || Boolean(edicion)}
          onClick={() => abrir({ tipo: 'titularidad' })}>Transferir a otra cuenta</button>}
        {pagina.canAdd && <button className="secondary" disabled={busy || Boolean(edicion) || !seleccionados.length}
          onClick={() => abrir({ tipo: 'baja', empleados: seleccionados })}>Eliminar seleccionados</button>}
        {seleccionados.length > 0 && <p role="status">Seleccionados {seleccionados.length}</p>}
      </div>
      <div className="tabla-desplazable" role="region" aria-label="Empleados del negocio" tabIndex={0}><table className="tabla-registros tabla-empleados">
        <thead><tr>
          {pagina.canAdd && <th scope="col"><input type="checkbox" aria-label="Seleccionar empleados de esta página"
            checked={todos} disabled={busy || !elegibles.length} onChange={event => marcar(elegibles, event.target.checked)} /></th>}
          <th scope="col">Nombre completo</th><th scope="col" className="columna-secundaria">Alias</th><th scope="col" className="columna-secundaria">Correo</th>
          <th scope="col" className="columna-secundaria">Negocio</th><th scope="col" className="columna-secundaria">Rol solicitado</th><th scope="col">Rol vigente</th><th scope="col" className="columna-secundaria">Gestiona encargados</th><th scope="col">Acciones</th>
        </tr></thead>
        <tbody>{pagina.members.map(empleado => {
          const activo = edicion?.tipo === 'editar' && edicion.empleado.user_id === empleado.user_id;
          const rolEditable = pagina.superAdmin || empleado.role !== 'administrador';
          return <tr key={empleado.user_id} className={activo ? 'edicion-fila' : undefined}>
            {pagina.canAdd && <td>{empleado.can_remove && <input type="checkbox" aria-label={'Seleccionar ' + empleado.email}
              checked={Boolean(seleccion[empleado.user_id])} disabled={busy} onChange={event => marcar([empleado], event.target.checked)} />}</td>}
            <td>{empleado.nombre ?? 'Sin registro'}
              <details className="solo-movil detalle-tabla"><summary>Ver datos</summary>
                <dl><dt>Alias</dt><dd>{empleado.alias ?? 'Sin registro'}</dd><dt>Correo</dt><dd>{empleado.email}</dd>
                  <dt>Negocio</dt><dd>{empleado.negocio}</dd><dt>Rol solicitado</dt><dd>{empleado.rol_solicitado ?? 'Sin registro'}</dd>
                  <dt>Gestiona encargados</dt><dd>{empleado.role === 'administrador' ? empleado.can_manage_workers ? 'Sí' : 'No' : '—'}</dd></dl>
              </details>
            </td>
            <td className="columna-secundaria">{empleado.alias ?? 'Sin registro'}</td>
            <td className="columna-secundaria">{empleado.email}</td><td className="columna-secundaria">{empleado.negocio}</td>
            <td className="columna-secundaria">{empleado.rol_solicitado ?? 'Sin registro'}</td>
            <td>{activo && rolEditable ? <select value={rol} aria-label="Rol vigente" onChange={event => setRol(event.target.value)}>
              <option value="encargado">Encargado</option><option value="estibador">Estibador</option>
              {pagina.superAdmin && <option value="administrador">Administrador</option>}
            </select> : <span className="estado-tabla">{empleado.rol_efectivo === 'dueno' ? 'Dueño' : empleado.rol_efectivo}</span>}
              {pagina.superAdmin && empleado.rol_efectivo !== 'dueno' && !activo && <button type="button" className="secondary"
                disabled={busy || Boolean(edicion)} onClick={() => abrir({ tipo:'titularidad',destino:empleado })}>Transferir titularidad</button>}
            </td>
            <td className="columna-secundaria">{empleado.role === 'administrador' ? empleado.can_manage_workers ? 'Sí' : 'No' : '—'}</td>
            <td>{activo ? <form className="edicion-empleado" onSubmit={guardar}>
              {rol === 'administrador' ? <label className="casilla"><input name="permiso" type="checkbox"
                defaultChecked={empleado.can_manage_workers} />Puede gestionar personal</label> : <>
                <label className="casilla"><input type="checkbox" name="solicitarViajes" defaultChecked={empleado.solicitar_viajes} />Solicitar viajes</label>
                <label className="casilla"><input type="checkbox" name="capturarTickets" defaultChecked={empleado.capturar_tickets} />Capturar tickets</label>
                <label className="casilla"><input type="checkbox" name="capturarGastos" defaultChecked={empleado.capturar_gastos} />Capturar gastos</label>
                <label className="casilla"><input type="checkbox" name="revisarOperaciones" disabled={rol !== 'encargado'}
                  defaultChecked={empleado.revisar_operaciones} />Revisar operaciones</label>
              </>}
              <label>Motivo<input name="reason" minLength={3} maxLength={300} required /></label>
              <div className="acciones"><button disabled={busy}>Guardar</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => setEdicion(undefined)}>Cancelar</button></div>
            </form> : <div className="acciones">
              {empleado.can_edit && <button className="secondary" disabled={busy || Boolean(edicion)} aria-label={'Editar ' + empleado.email}
                onClick={() => editarFila({ tipo:'editar',empleado })}>Editar</button>}
              {empleado.can_remove && <button className="secondary" disabled={busy || Boolean(edicion)} aria-label={'Dar de baja a ' + empleado.email}
                onClick={() => abrir({ tipo:'baja',empleados:[empleado] })}>×</button>}
            </div>}</td>
          </tr>;
        })}
        {pagina.canAdd && <tr className="edicion-fila">
          <td>--</td><td>--</td><td className="columna-secundaria">--</td>
          <td className={edicion?.tipo === 'alta' ? 'correo-alta' : 'columna-secundaria'}>{edicion?.tipo === 'alta'
            ? <input form="alta-empleado" name="email" type="email" aria-label="Correo de la cuenta registrada" placeholder="--" required />
            : '--'}</td>
          <td className="columna-secundaria">--</td><td className="columna-secundaria">--</td>
          <td>{edicion?.tipo === 'alta' ? <select form="alta-empleado" aria-label="Rol del nuevo empleado" value={rol}
            required onChange={event => setRol(event.target.value)}>
            <option value="">--</option><option value="encargado">Encargado</option><option value="estibador">Estibador</option>
            {pagina.canAddAdmin && <option value="administrador">Administrador</option>}
          </select> : '--'}</td>
          <td className="columna-secundaria">--</td>
          <td>{edicion?.tipo === 'alta' ? <form id="alta-empleado" className="edicion-empleado" onSubmit={guardar}>
            {rol === 'administrador' && <label className="casilla"><input name="permiso" type="checkbox" />Puede gestionar personal</label>}
            <label>Motivo<input name="reason" minLength={3} maxLength={300} placeholder="--" required /></label>
            <div className="acciones"><button disabled={busy}>Guardar</button>
              <button type="button" className="secondary" disabled={busy} onClick={() => setEdicion(undefined)}>Cancelar</button></div>
          </form> : <button type="button" disabled={busy || Boolean(edicion)} onClick={() => editarFila({ tipo:'alta' })}>Agregar empleado</button>}</td>
        </tr>}
        </tbody>
      </table></div>
      {!pagina.total && <p>Aún no hay empleados.</p>}
      <div className="acciones paginacion">
        <button className="secondary" disabled={busy || Boolean(edicion) || pagina.page <= 1} onClick={() => void cambiarPagina(pagina.page - 1)}>Anterior</button>
        <span>Página {pagina.page} de {Math.max(1, Math.ceil(pagina.total / 20))}</span>
        <button className="secondary" disabled={busy || Boolean(edicion) || pagina.page * 20 >= pagina.total}
          onClick={() => void cambiarPagina(pagina.page + 1)}>Siguiente</button>
      </div>
    </>}
    <dialog ref={dialogo} aria-labelledby="titulo-empleado" onCancel={event => { event.preventDefault(); cerrar(); }}>
      {modal && <form onSubmit={guardar}>
        <h2 id="titulo-empleado">{modal.tipo === 'solicitud' ? 'Resolver solicitud' :
          modal.tipo === 'titularidad' ? 'Transferir titularidad' : 'Confirmar baja'}</h2>
        {errorModal && <p role="alert" className="error">{errorModal}</p>}
        {modal.tipo === 'solicitud' && <>
          <p>{modal.solicitud.email} · {modal.solicitud.rol}</p>
          <label>Resolución<select value={resolucion} onChange={event => setResolucion(event.target.value as typeof resolucion)}>
            <option value="aprobar" disabled={!modal.solicitud.confirmado}>Aprobar</option>
            <option value="rechazar">Rechazar</option>
          </select></label>
        </>}
        {modal.tipo === 'titularidad' && <>
          <p>Titular actual: {pagina?.titularActual ?? 'Sin registro'}</p>
          {modal.destino ? <p>Nuevo titular: {modal.destino.nombre ? modal.destino.nombre+' · ' : ''}{modal.destino.email}</p>
            : <label>Correo de la nueva persona titular<input name="email" type="email" required /></label>}
          <label className="casilla"><input name="confirm" type="checkbox" required />Confirmo la transferencia de titularidad</label>
        </>}
        {modal.tipo === 'baja' && <>
          <p>Se revocará el acceso al negocio y a sus viajes asignados.</p>
          <ul>{modal.empleados.map(empleado => <li key={empleado.user_id}>{empleado.email}</li>)}</ul>
        </>}
        {(modal.tipo !== 'solicitud' || resolucion === 'rechazar') &&
          <label>Motivo<input name="reason" minLength={3} maxLength={300} required /></label>}
        <div className="acciones"><Volver etiqueta="Cerrar modal" disabled={busy} onClick={cerrar} />
          <button disabled={busy}>{modal.tipo === 'baja' ? 'Confirmar baja' : 'Guardar'}</button></div>
      </form>}
    </dialog>
  </section>;
}
