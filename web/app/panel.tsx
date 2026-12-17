'use client';

import { CancelarViaje, SolicitudesCancelacion, Traslados } from './gestion-viaje';
import { Catalogos, Evidencias, ExpedienteFiscal, ReporteNegocio, type FichaOperativa } from './gestion-negocio';
import { TablaRegistros } from './tabla-registros';
import { NegociosPlataforma, type NegocioPlataforma, type NegocioEliminado } from './negocios-plataforma';

import { usePathname, useRouter } from 'next/navigation';
import { AvisosGastos, type Aviso } from './avisos-gastos';
import { DatosFacturacion } from './facturacion';
import { Empleados } from './empleados';
import { RevisionSolicitud, ReferenciaViaje } from './solicitudes';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Apertura, confirmarSalida, DatosDelViaje, type DatosApertura } from './apertura';
import { Volver } from './volver';
import { Operacion, type Expediente } from './operacion';
import { Cobranza, type EstadoCobranza } from './cobranza';

type Business = { id: string; name: string; status: string; canOpen: boolean; canDelete: boolean; nextStatus: string | null };
type Profile = { email: string; solicitudAcceso?: { estado: string; rol: string; negocio: string; motivo: string | null } | null; superAdmin: boolean; canRegisterBusiness: boolean; businesses: Business[] };
type Details = {
  role: string;
  permisos?: { solicitarViajes: boolean; revisarOperaciones?:boolean };
  canManageTrips: boolean;
  encargadosSolicitudes: {user_id:string;nombre:string}[];
  canManageWorkers: boolean;
  requests: { id: string; datos: DatosApertura; status: 'pendiente' | 'devuelta' | 'aprobada' | 'cancelada' | 'pendiente_correccion'; version: number; source_trip_id: string | null; reason: string | null;
    trip_id: string | null; email: string; can_approve: boolean; puede_revisar:boolean; puede_tomar:boolean; encargado_id:string|null; encargado_nombre:string|null; es_solicitante:boolean;
    history: { id: number; action: string; email: string; created_at: string; reason: string | null }[] | null }[];
  trips: { id: string; reference: string; customer: string; assigned: string[]; apertura: DatosApertura | null; can_open: boolean; vehicle: DatosApertura; vehicle_assigned: boolean; can_assign_vehicle: boolean; reasignado_en: string | null; cancelado_en: string | null; motivo_cancelacion?: string; responsable_cancelacion?: string; cerrado_en: string | null }[];
  members: { user_id: string; email: string; role: 'administrador' | 'encargado' | 'estibador'; can_manage_workers: boolean }[];
  history: { id: string; action: string; email: string; created_at: string; details: Record<string, string> }[];
};
const estadoViaje = (viaje: Details['trips'][number]) =>
  viaje.cancelado_en ? 'Cancelado' : viaje.reasignado_en ? 'Reasignado' : viaje.cerrado_en ? 'Cerrado' : 'Abierto';
const estadoSolicitud: Record<Details['requests'][number]['status'],string> = {
  pendiente:'Pendiente de aprobación',devuelta:'Devuelta',cancelada:'Cancelada',
  pendiente_correccion:'Pendiente de corrección',aprobada:'Aprobada',
};
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

async function request<T>(path: string, token = '', method = 'GET', body?: object, cache?: RequestCache): Promise<T> {
  const response = await fetch(api + path, {
    method,
    cache,
    headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(data.message ?? 'No se pudo completar la operación.'), { data, status: response.status });
  }
  return data as T;
}

type Apartado = 'inicio' | 'compras' | 'viajes' | 'solicitudes' | 'cobranza' | 'administracion' | 'historial';
const menuNegocio: { id: Apartado; etiqueta: string; administrativo?: boolean }[] = [
  { id: 'inicio', etiqueta: 'Inicio' }, { id: 'viajes', etiqueta: 'Viajes' },
  { id: 'solicitudes', etiqueta: 'Solicitudes' },
  { id: 'cobranza', etiqueta: 'Cobranza', administrativo: true },
  { id: 'administracion', etiqueta: 'Administración', administrativo: true },
];

function guardarRuta(negocio: string, apartado: Apartado = 'inicio', viaje = '') {
  const contexto = new URLSearchParams({ negocio, apartado });
  if (viaje) contexto.set('viaje', viaje);
  const ruta = '/?' + contexto;
  if (window.location.pathname + window.location.search !== ruta) window.history.pushState(null, '', ruta);
}

export default function Panel() {
  const router = useRouter();
  const pathname = usePathname();
  const rutaEmpleados = /^\/negocios\/([^/]+)\/empleados$/.exec(pathname);
  const [apartado, setApartado] = useState<Apartado>('inicio');
  const [viajeSeleccionado, setViajeSeleccionado] = useState('');
  const [token, setToken] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [register, setRegister] = useState(false);
  const [recuperar, setRecuperar] = useState(false);
  const [negociosRegistro, setNegociosRegistro] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [viaje, setViaje] = useState<string | null>(null);
  const [captura, setCaptura] = useState<string | null>(null);
  const [eliminar, setEliminar] = useState(false);
  const [nombre, setNombre] = useState('');
  const [duplicado, setDuplicado] = useState<{ existingId: string | null } | null>(null);
  const [registroNegocio, setRegistroNegocio] = useState(false);
  const negocioEmpleados = profile?.businesses.find(item => item.id === rutaEmpleados?.[1] && item.canOpen);
  const consultarEmpleados = useCallback(<T,>(sufijo: string, method?: string, body?: object) =>
    request<T>('/businesses/' + negocioEmpleados?.id + '/members' + sufijo, token, method, body),
  [negocioEmpleados?.id, token]);
  const revisaSolicitudes=Boolean(details?.canManageTrips || (details?.role==='encargado' && details.permisos?.revisarOperaciones));
  const pendientesSol=details?.requests.filter(item=>item.puede_revisar ||
    (item.es_solicitante && ['devuelta','pendiente_correccion'].includes(item.status))) ?? [];
  function elegirEncargado(inicial='') {
    return !!details?.encargadosSolicitudes?.length && <label>Encargado de viaje<select name="encargadoId" defaultValue={inicial}>
      <option value="">Sin asignar</option>{details.encargadosSolicitudes.map(persona=><option key={persona.user_id} value={persona.user_id}>{persona.nombre}</option>)}
    </select></label>;
  }
  const encargados = details?.members.filter(item => ['encargado','estibador'].includes(item.role)) ?? [];
  const base = '/businesses/' + business?.id;

  const consultarGestion = useCallback(<T,>(ruta:string,datos?:object) => request<T>(ruta,token,datos?'POST':'GET',datos),[token]);
  const obtenerArchivo = useCallback(async(ruta:string)=>{
    const respuesta=await fetch(api+ruta,{headers:{Authorization:'Bearer '+token}});
    if(!respuesta.ok) throw Error('El archivo no está disponible.');
    return respuesta.blob();
  },[token]);
  const [catalogoPorNegocio,setCatalogoPorNegocio]=useState<{ ruta:string;fichas:FichaOperativa[] }>();
  const catalogoOperativo=catalogoPorNegocio?.ruta===base ? catalogoPorNegocio.fichas : [];
  const [revisionVista,setRevisionVista]=useState(0);
  useEffect(()=>{
    let vigente=true;
    if(business?.canOpen) consultarGestion<FichaOperativa[]>(base+'/catalogo-operativo')
      .then(fichas=>{if(vigente) setCatalogoPorNegocio({ruta:base,fichas:fichas.filter(f=>f.activo)});})
      .catch(()=>{if(vigente) setCatalogoPorNegocio(undefined);});
    else setCatalogoPorNegocio(undefined);
    return ()=>{vigente=false;};
  },[base,business?.canOpen,consultarGestion,apartado]);
  async function refrescarViaje() {
    if(business) await select(business);
    setRevisionVista(n=>n+1);
  }

  const rutaOperacion = base + '/trips/' + viaje + '/operation';
  const cargarAvisos = useCallback(() => request<Aviso[]>(base + '/avisos-gastos',token),[base,token]);
  const cargarOperacion = useCallback(() => request<Expediente>(rutaOperacion, token), [rutaOperacion, token, revisionVista]);
  const registrarOperacion = (datos: object) => request(rutaOperacion, token, 'POST', datos);

  const rutaCobranza = base + '/cobranza';
  const cargarCobranza = useCallback(() => request<EstadoCobranza>(rutaCobranza, token, 'GET', undefined, 'no-store'), [rutaCobranza, token]);
  const registrarCobranza = (datos: object) => request(rutaCobranza, token, 'POST', datos);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo completar la operación.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<void>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void run(async () => {
      await action(data);
      form.reset();
      delete form.dataset.dirty;
    });
  }

  async function exportarNegocio() {
    const contenido = await request<object>(base + '/export', token);
    const url = URL.createObjectURL(new Blob([JSON.stringify(contenido, null, 2)], { type: 'application/json' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'ponitero-viajes-' + business?.id + '.json';
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function select(item: Business, accessToken = token) {
    const contenido = item.canOpen ? await request<Details>('/businesses/' + item.id, accessToken) : null;
    if (item.id !== business?.id) {
      setViaje(null);
      setViajeSeleccionado('');
      setApartado('inicio');
      setCaptura(null);
      setEliminar(false);
    }
    setBusiness(item);
    setDetails(contenido);
    const cancelado = contenido?.trips.find(v=>v.id===viajeSeleccionado && v.cancelado_en);
    if (item.id === business?.id && cancelado && (apartado==='compras' || apartado==='viajes')) {
      setApartado('historial');
      setViaje(cancelado.can_open ? cancelado.id : null);
      setCaptura(null);
      guardarRuta(item.id,'historial',cancelado.id);
    }
    return contenido;
  }

  async function write(path: string, data: object, method = 'POST') {
    await request(path, token, method, data);
    const updated = await request<Profile>('/me', token);
    setProfile(updated);
    const selected = updated.businesses.find(item => item.id === business?.id);
    if (selected) await select(selected);
    else {
      setBusiness(null);
      setDetails(null);
      setViaje(null);
    }
    setNotice('Cambios guardados.');
  }

  const cargarNegociosPlataforma = useCallback(() =>
    request<NegocioPlataforma[]>('/platform/businesses', token, 'GET', undefined, 'no-store'), [token]);

  async function aprobarNegocioPlataforma(id: string, motivo: string) {
    let conflicto = false;
    try {
      await request('/businesses/' + id + '/status', token, 'PATCH', { status: 'aprobado', reason: motivo });
    } catch (error) {
      if (!(error instanceof Error && 'status' in error && error.status === 409)) throw error;
      conflicto = true;
    }
    setProfile(await request<Profile>('/me', token, 'GET', undefined, 'no-store'));
    return conflicto;
  }

  const cargarNegociosEliminados = useCallback(() =>
    request<NegocioEliminado[]>('/platform/businesses/deleted', token, 'GET', undefined, 'no-store'), [token]);

  async function restaurarNegocioPlataforma(id: string, motivo: string) {
    let yaRestaurado = false;
    try {
      await request('/platform/businesses/' + id + '/restore', token, 'POST', { confirm:true, reason:motivo });
    } catch (error) {
      if (!(error instanceof Error && 'data' in error && error.data
        && typeof error.data === 'object' && 'codigo' in error.data
        && error.data.codigo === 'negocio_ya_restaurado')) throw error;
      yaRestaurado = true;
    }
    setProfile(await request<Profile>('/me', token, 'GET', undefined, 'no-store'));
    return yaRestaurado;
  }

  function cambiarApartado(valor: Apartado, seleccionar = '') {
    if (!business || !confirmarSalida()) return;
    const trip = details?.trips.find(item=>item.id===seleccionar);
    if (trip?.cancelado_en && (valor==='viajes' || valor==='compras')) valor='historial';
    guardarRuta(business.id, valor, seleccionar);
    setApartado(valor);
    setViajeSeleccionado(seleccionar);
    setViaje((valor === 'viajes' || valor === 'compras' || valor==='historial') && trip?.can_open ? seleccionar : null);
    setCaptura(null);
  }

  function recuperarVista(contenido: Details | null) {
    const contexto = new URLSearchParams(window.location.search);
    let destino: Apartado = contexto.get('apartado')==='historial' ? 'historial' : contexto.get('apartado') === 'compras' && contenido?.canManageTrips
      ? 'compras' : menuNegocio.find(item => item.id === contexto.get('apartado') &&
      (!item.administrativo || contenido?.canManageTrips))?.id ?? 'inicio';
    const seleccionado = contenido?.trips.find(item => item.id === contexto.get('viaje'));
    if (seleccionado?.cancelado_en && (destino==='viajes' || destino==='compras')) destino='historial';
    const folio = seleccionado && (destino==='historial' ? seleccionado.cancelado_en :
      destino === 'viajes' || destino === 'compras' || destino === 'cobranza') ? seleccionado.id : '';
    setApartado(destino);
    setViajeSeleccionado(folio);
    setViaje((destino === 'viajes' || destino === 'compras' || destino==='historial') && seleccionado?.can_open && folio ? folio : null);
    setCaptura(null);
  }

  useEffect(() => {
    if (!profile || !token) return;
    function volverEnHistorial() {
      if (window.location.pathname !== '/') return;
      if (!confirmarSalida()) {
        if (business) guardarRuta(business.id, apartado, viajeSeleccionado);
        return;
      }
      const id = new URLSearchParams(window.location.search).get('negocio');
      const item = profile?.businesses.find(negocio => negocio.id === id);
      if (!item) {
        setBusiness(null);
        setDetails(null);
        setApartado('inicio');
        setViaje(null);
        setViajeSeleccionado('');
        setCaptura(null);
        return;
      }
      if (item.id === business?.id && details) recuperarVista(details);
      else {
        void request<Details>('/businesses/' + item.id, token)
          .then(contenido => {
            if (new URLSearchParams(window.location.search).get('negocio') !== item.id) return;
            setBusiness(item);
            setDetails(contenido);
            recuperarVista(contenido);
          })
          .catch(error => setError(error.message));
      }
    }
    window.addEventListener('popstate', volverEnHistorial);
    return () => window.removeEventListener('popstate', volverEnHistorial);
  }, [apartado, business, details, profile, token, viajeSeleccionado]);

  function abrirCaptura(id: string) {
    if (!confirmarSalida()) return;
    setViaje(null);
    setCaptura(id);
  }

  function enviarApertura(path: string, method: string) {
    return (event:FormEvent<HTMLFormElement>,datos:DatosApertura) => {
      const encargadoId = new FormData(event.currentTarget).get('encargadoId');
      void run(async () => {
        await write(path,{...datos,...(encargadoId!==null && {encargadoId:encargadoId || null})},method);
        setCaptura(null);
      });
    };
  }

  async function registrarNegocio() {
    const body = { name: nombre };
    const match = await request<{ duplicate: boolean; existingId: string | null }>('/businesses/name-check', token, 'POST', body);
    if (match.duplicate) {
      setDuplicado(match);
      return;
    }
    try {
      await write('/businesses', body);
      setNombre('');
      setRegistroNegocio(false);
    } catch (error) {
      if (error instanceof Error && 'data' in error) {
        const data = error.data as { duplicate?: boolean; existingId: string | null };
        if (data.duplicate) {
          setDuplicado(data);
          return;
        }
      }
      throw error;
    }
  }

  const viajesOperativos = details?.trips.filter(trip=>!trip.cancelado_en) ?? [];
  const viajesCancelados = details?.trips.filter(trip=>trip.cancelado_en) ?? [];
  const volverAlListado = apartado==='historial' ? 'historial' : apartado==='compras' ? 'compras' : 'viajes';

  if (pathname === '/restablecer-contrasena') return null;

  return <main onChange={event => {
    const campo = event.target as HTMLInputElement | HTMLSelectElement;
    if (campo.form && !campo.form.hasAttribute('data-dirty')) campo.form.dataset.dirty = 'true';
  }}>
    <header><strong>ponitero</strong>
      {profile && <button type="button" disabled={busy} onClick={() => {
        if (!confirmarSalida()) return;
        if (window.location.pathname === '/') window.history.replaceState(null, '', '/');
        setCaptura(null); setEliminar(false); setNombre(''); setDuplicado(null); setRegistroNegocio(false);
        setApartado('inicio'); setViajeSeleccionado('');
        setViaje(null); setToken(''); setProfile(null); setBusiness(null); setDetails(null); setError(''); setNotice('');
      }}>Cerrar sesión</button>}
    </header>
    {error && <p role="alert" className="error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!profile ? <section className="panel login">
      <h1>{recuperar ? 'Recuperar contraseña' : register ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      {recuperar ? <>
        <form onSubmit={event => submit(event, async data => {
          const resultado = await request<{message:string}>('/auth/password-recovery', '', 'POST', { email:data.get('email') });
          setNotice(resultado.message);
        })}>
          <label>Correo de la cuenta<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <button disabled={busy}>Enviar enlace</button>
        </form>
        <button type="button" className="secondary" disabled={busy} onClick={() => {
          setRecuperar(false);
          setError('');
          setNotice('');
        }}>Volver a iniciar sesión</button>
      </> : <>
      <form key={String(register)} onSubmit={event => submit(event, async data => {
        const body = { email: data.get('email'), password: data.get('password') };
        if (register) {
          const result = await request<{ message: string }>('/auth/register', '', 'POST', { ...body,
            nombre: data.get('nombre'), alias: data.get('alias'), negocio: data.get('negocio'),
            rolSolicitado: data.get('rolSolicitado'),
          });
          setRegister(false);
          setNotice(result.message);
          return;
        }
        const session = await request<{ accessToken: string }>('/auth/login', '', 'POST', body);
        const perfil = await request<Profile>('/me', session.accessToken);
        setProfile(perfil);
        setToken(session.accessToken);
        if (!rutaEmpleados) {
          const destino = new URLSearchParams(window.location.search).get('negocio');
          const negocio = perfil.businesses.find(item => item.id === destino);
          if (negocio) recuperarVista(await select(negocio, session.accessToken));
        }
      })}>
        {register && <>
          <label>Nombre completo<input name="nombre" autoComplete="name" minLength={2} maxLength={150} required /></label>
          <label>Alias o apodo<input name="alias" autoComplete="nickname" maxLength={80} required /></label>
          <label>Negocio<select name="negocio" required defaultValue="">
            <option value="" disabled>Selecciona un negocio</option>
            {negociosRegistro.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
          <label>Rol solicitado<select name="rolSolicitado" required defaultValue="">
            <option value="" disabled>Selecciona un rol</option>
            <option value="estibador">Estibador</option><option value="encargado">Encargado</option>
            <option value="administrador">Administrador</option>
          </select></label>
        </>}
        <label>Correo<input name="email" type="email" autoComplete="email" required /></label>
        <label>Contraseña<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} required /></label>
        <button disabled={busy}>{register ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
      {register ? <Volver etiqueta="Volver al inicio de sesión" disabled={busy} onClick={() => {
        if (confirmarSalida()) setRegister(false);
      }} /> : <button type="button" className="secondary" disabled={busy} onClick={() => void run(async () => {
        setNegociosRegistro(await request('/auth/negocios'));
        setRegister(true);
      })}>
        Crear cuenta
      </button>}
      {!register && <button type="button" className="secondary" disabled={busy} onClick={() => {
        setRecuperar(true);
        setError('');
        setNotice('');
      }}>¿Olvidaste tu contraseña?</button>}
      </>}
    </section> : rutaEmpleados ? negocioEmpleados ? <Empleados
      key={negocioEmpleados.id} nombre={negocioEmpleados.name}
      consultar={consultarEmpleados}
      volver={() => void run(async () => {
        await select(negocioEmpleados);
        setApartado('administracion');
        router.push('/?negocio=' + negocioEmpleados.id + '&apartado=administracion');
      })} /> : <section className="panel">
        <Volver etiqueta="Volver a negocios" onClick={() => router.push('/')} />
        <p>El negocio no está disponible.</p>
      </section> : <>
      <h1>{profile.superAdmin ? 'Administración general' : 'Mis negocios'}</h1>
      <p>{profile.email}</p>
      {profile.solicitudAcceso && <p>Solicitud de acceso {profile.solicitudAcceso.estado} · {profile.solicitudAcceso.negocio}
        {' · '}{profile.solicitudAcceso.rol}{profile.solicitudAcceso.motivo && ' · ' + profile.solicitudAcceso.motivo}</p>}
      <div className="workspace">
        <aside className="panel">
          <h2>Negocios</h2>
          {!profile.businesses.length && <p>Aún no tienes negocios vinculados.</p>}
          {profile.businesses.map(item => <button className="business secondary" key={item.id}
            aria-pressed={item.id === business?.id} disabled={busy} onClick={() => { if (confirmarSalida() && business?.id !== item.id) void run(async () => {
              await select(item);
              guardarRuta(item.id);
            }); }}>
            <strong>{item.name}</strong><span>{item.status}</span>
          </button>)}
          {profile.canRegisterBusiness && (registroNegocio ? <form data-dirty={Boolean(nombre)}
            onSubmit={event => submit(event, registrarNegocio)}>
            <label>Nombre del negocio<input value={nombre} onChange={event => setNombre(event.target.value)}
              readOnly={Boolean(duplicado)} minLength={2} maxLength={100} required /></label>
            {duplicado ? <>
              <p role="alert">Ya existe un negocio con ese nombre.</p>
              <button type="button" onClick={event => {
                const form = event.currentTarget.form;
                setDuplicado(null);
                requestAnimationFrame(() => form?.querySelector('input')?.focus());
              }}>Cambiar el nombre</button>
              {duplicado.existingId && <button type="button" className="secondary" disabled={busy}
                onClick={() => void run(async () => {
                  const actualizado = await request<Profile>('/me', token);
                  setProfile(actualizado);
                  const existente = actualizado.businesses.find(item => item.id === duplicado.existingId);
                  if (existente) {
                    await select(existente);
                    guardarRuta(existente.id);
                    setDuplicado(null);
                    setRegistroNegocio(false);
                  } else setDuplicado({ existingId: null });
                })}>Ir al negocio existente</button>}
            </> : <button disabled={busy}>Registrar negocio</button>}
            <Volver disabled={busy} onClick={() => {
              setDuplicado(null);
              setRegistroNegocio(false);
            }} />
          </form> : <button type="button" disabled={busy} onClick={() => setRegistroNegocio(true)}>Registrar negocio</button>)}
          {business && details && <nav className="menu-negocio" aria-label="Apartados del negocio">
            {menuNegocio.filter(item => !item.administrativo || details.canManageTrips).map(item => <button key={item.id}
              type="button" className={apartado === item.id ? undefined : 'secondary'}
              aria-current={apartado === item.id ? 'page' : undefined} disabled={busy}
              onClick={() => { if (apartado !== item.id) cambiarApartado(item.id); }}>{item.etiqueta}</button>)}
          </nav>}
        </aside>
        {profile.superAdmin && !business && <NegociosPlataforma cargar={cargarNegociosPlataforma}
          aprobar={aprobarNegocioPlataforma} cargarEliminados={cargarNegociosEliminados}
          restaurar={restaurarNegocioPlataforma} abrir={id => void run(async () => {
            const item = profile.businesses.find(negocio => negocio.id === id);
            if (!item) return;
            await select(item);
            guardarRuta(item.id);
          })} />}
        {business && <section className="panel">
          <div className="encabezado-negocio">
            <Volver etiqueta="Volver a negocios" disabled={busy} onClick={() => {
              if (!confirmarSalida()) return;
              window.history.pushState(null, '', '/');
              setBusiness(null); setDetails(null); setViaje(null); setViajeSeleccionado(''); setApartado('inicio'); setCaptura(null); setEliminar(false);
            }} />
            <h2>{business.name}</h2>
            {details && !details.canManageTrips && details.permisos?.solicitarViajes && captura !== 'nueva' && <button type="button" disabled={busy} onClick={() => abrirCaptura('nueva')}>
              {details.canManageTrips ? 'Registrar viaje' : 'Solicitar viaje'}
            </button>}
          </div>
          <p>{business.status}{details && ' · ' + details.role}</p>
          {details && !details.canManageTrips && captura === 'nueva' && <Apertura catalogo={catalogoOperativo} titulo={details.canManageTrips ? 'Registrar viaje' : 'Enviar solicitud'}
            busy={busy} volver={() => setCaptura(null)}
            camposExtra={elegirEncargado()} enviar={enviarApertura(base + (details.canManageTrips ? '/trips' : '/trip-requests'), 'POST')} />}
          {!business.canOpen && <p>El negocio requiere aprobación para habilitar la operación.</p>}
          {(!business.canOpen || apartado === 'administracion') && <>
            <h3>Administración</h3>
            {details?.canManageTrips && <div className="acciones">
              <button type="button" disabled={busy} onClick={() => {
                if (confirmarSalida()) router.push('/negocios/' + business.id + '/empleados');
              }}>Empleados</button>
              <button type="button" disabled={busy} onClick={() => void run(exportarNegocio)}>Exportar viajes</button>
            </div>}
          {business.canOpen && details?.canManageTrips && <DatosFacturacion key={base} ruta={base + '/facturacion'} token={token} />}
          {business.nextStatus && <form onSubmit={event => submit(event, data =>
            write(base + '/status', { status: business.nextStatus, reason: data.get('reason') }, 'PATCH'))}>
            <label>Motivo<input name="reason" minLength={3} maxLength={300} required /></label>
            <button disabled={busy}>{business.nextStatus === 'suspendido' ? 'Suspender negocio' : 'Aprobar negocio'}</button>
          </form>}
          {business.canDelete && (eliminar ? <form onSubmit={event => submit(event, async data => {
            await write(base, { confirm: true, reason: data.get('reason') }, 'DELETE');
            setEliminar(false);
          })}>
            <p role="alert">Eliminar {business.name} revocará el acceso al negocio, sus viajes y sus solicitudes. Se conservará el historial.</p>
            <label>Motivo<input name="reason" minLength={3} maxLength={300} required /></label>
            <div className="acciones">
              <Volver disabled={busy} onClick={() => { if (confirmarSalida()) setEliminar(false); }} />
              <button disabled={busy}>Confirmar eliminación</button>
            </div>
          </form> : <button type="button" className="secondary" disabled={busy}
            onClick={() => setEliminar(true)}>Eliminar negocio</button>)}
          </>}
          {details && apartado === 'inicio' && <section>
            {!details.canManageTrips && <AvisosGastos cargar={cargarAvisos} />}
            <h3>Pendientes</h3>
            <h4>{revisaSolicitudes ? 'Solicitudes por revisar o corregir' : 'Solicitudes por corregir'}</h4>
            <TablaRegistros nombre="Solicitudes pendientes" columnas={['Folio','Cliente','Estado']}
              filas={pendientesSol.map(item=>({
                  id:item.id,celdas:[item.datos.reference,item.datos.customer,<span className="estado-tabla" key="estado">{estadoSolicitud[item.status]}</span>],
                  acciones:<button type="button" className="secondary" onClick={() => {
                    cambiarApartado('solicitudes');
                    requestAnimationFrame(() => {
                      const registro = document.getElementById('solicitud-' + item.id);
                      const control = document.getElementById('abrir-solicitud-' + item.id);
                      if (control?.getAttribute('aria-expanded') === 'false') control.click();
                      requestAnimationFrame(() => registro?.focus());
                    });
                  }}>Abrir solicitud</button>,
                }))} />
            {!pendientesSol.length && <p>Sin solicitudes pendientes.</p>}
            <h4>{details.canManageTrips ? 'Viajes abiertos' : 'Mis viajes asignados'}</h4>
            <TablaRegistros nombre="Viajes abiertos" columnas={['Folio','Cliente','Estado']}
              filas={details.trips.filter(item=>estadoViaje(item)==='Abierto').map(item=>({
                id:item.id,celdas:[item.reference,item.customer,<span className="estado-tabla" key="estado">{item.can_open ? 'Abierto' : 'Apertura pendiente'}</span>],
                acciones:<button type="button" className="secondary" onClick={()=>cambiarApartado('viajes',item.id)}>Abrir viaje</button>,
              }))} />
            {!details.trips.some(item => !item.cerrado_en && !item.reasignado_en && !item.cancelado_en) && <p>Sin viajes abiertos.</p>}
            {details.canManageTrips && <button type="button" className="secondary"
              onClick={() => cambiarApartado('cobranza')}>Consultar saldos</button>}
          </section>}
          {details?.canManageTrips && apartado === 'cobranza' && <>
            <Cobranza key={business.id} excedentes={{ruta:base+'/saldos-operativos',consultar:consultarGestion}} viajeFiltrado={viajeSeleccionado} limpiarFiltro={() => cambiarApartado('cobranza')} abrirHistorial={id=>cambiarApartado('historial',id)}
              cargar={cargarCobranza} registrar={registrarCobranza} ruta={rutaCobranza} obtener={obtenerArchivo} />
          </>}
          {details && apartado !== 'cobranza' && <>
            {apartado === 'compras' && !viajeSeleccionado && <>
              <h3>Comprar a productores</h3>
              {!viajesOperativos.length ? <p>Aún no hay viajes disponibles.</p> :
                <label>Elegir viaje<select value="" disabled={busy}
                  onChange={event => cambiarApartado('compras', event.target.value)}>
                  <option value="" disabled>Selecciona un viaje</option>
                  {viajesOperativos.map(item => <option key={item.id} value={item.id}>
                    {item.reference} · {item.customer} · {item.cancelado_en ? 'Cancelado' : item.reasignado_en ? 'Reasignado' : item.cerrado_en ? 'Cerrado' : 'Abierto'}
                  </option>)}
                </select></label>}
            </>}
            {(apartado === 'viajes' || apartado==='historial' || (apartado === 'compras' && viajeSeleccionado)) && <>
            <h3>{apartado==='historial' ? 'Historial de viajes · Cancelados' : apartado === 'compras' ? 'Comprar a productores' : 'Viajes'}</h3>
            {apartado==='viajes' && <button type="button" className="secondary" onClick={()=>cambiarApartado('historial')}>Historial de viajes</button>}
            {apartado==='historial' && !viajeSeleccionado && <>
              <button type="button" className="secondary" onClick={()=>cambiarApartado('viajes')}>Volver a Viajes</button>
              {!viajesCancelados.length && <p>Sin viajes cancelados.</p>}
              <TablaRegistros nombre="Viajes cancelados" columnas={['Folio','Cliente','Fecha de cancelación',
                {titulo:'Motivo',detalle:true},{titulo:'Responsable',detalle:true}]}
                filas={viajesCancelados.map(trip=>({id:trip.id,celdas:[trip.reference,trip.customer,
                  new Date(trip.cancelado_en!).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'}),
                  trip.motivo_cancelacion,trip.responsable_cancelacion],
                  acciones:<button type="button" className="secondary" onClick={()=>cambiarApartado('historial',trip.id)}>Abrir histórico</button>}))} />
            </>}
            {apartado === 'viajes' && details.canManageTrips && <button type="button" className="secondary" disabled={busy}
              onClick={()=>cambiarApartado('compras',viajeSeleccionado)}>Comprar a productores</button>}
            {apartado === 'viajes' && details.canManageTrips && <>
              {captura === 'nueva' ? <Apertura catalogo={catalogoOperativo} titulo="Registrar viaje" busy={busy} volver={() => setCaptura(null)}
                enviar={enviarApertura(base + '/trips', 'POST')} /> :
                <button type="button" disabled={busy} onClick={() => abrirCaptura('nueva')}>Registrar viaje</button>}
            </>}
            {apartado==='viajes' && !viajesOperativos.length && <p>Aún no hay viajes disponibles.</p>}
            {apartado==='viajes' && !viajeSeleccionado && <TablaRegistros nombre="Viajes del negocio"
              columnas={['Folio','Cliente',{ titulo:'Vehículo',detalle:true },'Estado']}
              filas={[...viajesOperativos].sort((a,b)=>Number(estadoViaje(b)==='Abierto')-Number(estadoViaje(a)==='Abierto'))
                .map(trip=>({ id:trip.id,celdas:[trip.reference,trip.customer,trip.vehicle.placas,
                  <span className="estado-tabla" key="estado">{estadoViaje(trip)}</span>],
                  acciones:<button type="button" className="secondary" disabled={busy}
                    onClick={()=>cambiarApartado('viajes',trip.id)}>Abrir viaje</button> }))} />}
            {(apartado==='historial' ? viajesCancelados : viajesOperativos).filter(trip => trip.id === viajeSeleccionado).map(trip => <article id={'viaje-' + trip.id} key={trip.id}>
              <strong>{trip.reference}</strong> · {trip.customer} · {trip.cancelado_en ? 'Cancelado' : trip.reasignado_en ? 'Reasignado' : trip.cerrado_en ? 'Cerrado' : 'Abierto'}
              {trip.cancelado_en && <p>Cancelado el {new Date(trip.cancelado_en).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City'})}
                {trip.motivo_cancelacion && <> · {trip.motivo_cancelacion}</>}
                {trip.responsable_cancelacion && <> · {trip.responsable_cancelacion}</>}</p>}
              {viajeSeleccionado && !viaje && <p><Volver etiqueta={apartado === 'compras' ? 'Volver al selector de viajes' : 'Volver al listado de viajes'}
                onClick={() => cambiarApartado(volverAlListado)} /></p>}
              {trip.can_open ? <p>{viaje === trip.id ?
                <Volver etiqueta={apartado === 'compras' ? 'Volver al selector de viajes' : 'Volver al listado de viajes'} disabled={busy}
                  onClick={() => cambiarApartado(volverAlListado)} /> :
                <button type="button" className="secondary" disabled={busy} onClick={() => {
                  cambiarApartado(volverAlListado, trip.id);
                }}>Abrir expediente</button>}</p> :
                details.canManageTrips && !trip.reasignado_en && !trip.cancelado_en ? captura === trip.id ?
                  <Apertura catalogo={catalogoOperativo} key={trip.id} titulo="Guardar apertura" busy={busy} folioFijo vehiculoFijo={trip.vehicle_assigned}
                    inicial={{ reference: trip.reference, customer: trip.customer, ...trip.vehicle }} volver={() => setCaptura(null)}
                    enviar={enviarApertura(base + '/trips/' + trip.id + '/opening', 'PATCH')} />
                  : <p><button type="button" disabled={busy} onClick={() => abrirCaptura(trip.id)}>Completar apertura</button></p>
                : !trip.cancelado_en && <p>Administración debe completar los acuerdos del viaje.</p>}
              {trip.vehicle_assigned ? viaje !== trip.id && <details><summary>Vehículo · {trip.vehicle.placas}</summary>
                <DatosDelViaje datos={trip.vehicle} />
              </details> : trip.can_assign_vehicle && captura !== trip.id && (captura === 'vehiculo-' + trip.id ?
                <Apertura catalogo={catalogoOperativo} key={'vehiculo-' + trip.id} titulo="Asignar vehículo" soloVehiculo busy={busy}
                  inicial={trip.vehicle} volver={() => setCaptura(null)}
                  enviar={enviarApertura(base + '/trips/' + trip.id + '/vehicle', 'PATCH')} /> :
                <p><button type="button" className="secondary" disabled={busy}
                  onClick={() => abrirCaptura('vehiculo-' + trip.id)}>Asignar vehículo</button></p>)}
              <CancelarViaje key={trip.id} ruta={base+'/trips/'+trip.id+'/cancelacion'} consultar={consultarGestion}
                cancelar={async motivo=>{
                  await write(base+'/trips/'+trip.id+'/operation',{accion:'cancelarViaje',motivo});
                  setRevisionVista(n=>n+1);
                }} cambio={refrescarViaje} />
              {details.canManageTrips && <Traslados ruta={base+'/trips/'+trip.id+'/traslados'} consultar={consultarGestion}
                puedeTrasladar={Boolean(trip.cancelado_en)} actualizar={refrescarViaje} />}
              {trip.can_open && <Evidencias ruta={base+'/trips/'+trip.id+'/evidencias'} consultar={consultarGestion} obtener={obtenerArchivo} />}
              {viaje === trip.id && <>
                <Operacion key={trip.id} catalogo={catalogoOperativo}
                  notas={{ viaje:base+'/trips/'+trip.id,cobranza:rutaCobranza,consultar:consultarGestion,obtener:obtenerArchivo }} seccionInicial={apartado === 'compras' ? 'compras' : 'resumen'} aperturaViaje={trip.apertura} vehiculo={trip.vehicle}
                  claveBorrador={`ponitero:ticket:${profile.email}:${business.id}:${trip.id}`}
                  facturacion={{ token, compras:base + '/trips/' + trip.id + '/remisiones-compra', cliente:trip.customer, catalogo:base + '/facturacion', ruta:base + '/trips/' + trip.id + '/remision' }}
                  abrirCobranza={() => cambiarApartado('cobranza', trip.id)} cargar={cargarOperacion} registrar={registrarOperacion} administra={details.canManageTrips}
                  encargados={encargados} asignado={trip.assigned.length === 1 ? trip.assigned[0] : ''}
                  reasignar={async datos => {
                    await request(base + '/trips/' + trip.id + '/reassignment', token, 'POST', datos);
                    if (business) await select(business);
                  }} />
              </>}
              {details.canManageTrips && <>
                <p>{encargados.filter(item => trip.assigned.includes(item.user_id)).map(item => item.email).join(', ') || 'Sin encargado asignado'}</p>
                {!trip.reasignado_en && !trip.cancelado_en && encargados.some(item => !trip.assigned.includes(item.user_id)) && <form onSubmit={event => submit(event, data =>
                  write(base + '/trips/' + trip.id + '/assignments', { userId: data.get('userId') }))}>
                  <label>Encargado<select name="userId" required defaultValue="">
                    <option value="" disabled>Selecciona una cuenta</option>
                    {encargados.filter(item => !trip.assigned.includes(item.user_id)).map(item =>
                      <option key={item.user_id} value={item.user_id}>{item.email}</option>)}
                  </select></label>
                  <button disabled={busy}>Asignar viaje</button>
                </form>}
              </>}
            </article>)}
            </>}
            {apartado === 'solicitudes' && <>
            <h3>{revisaSolicitudes ? 'Solicitudes de viaje' : 'Mis solicitudes'}</h3>
            <SolicitudesCancelacion ruta={base+'/cancelaciones'} consultar={consultarGestion} abrir={id=>cambiarApartado('viajes',id)} />
            {!details.requests.length && <p>Aún no hay solicitudes.</p>}
            <TablaRegistros nombre="Solicitudes de viaje"
              columnas={['Folio','Cliente','Estado',...(revisaSolicitudes ? [{ titulo:'Solicitante',detalle:true }] : [])]}
              filas={[...details.requests].sort((a,b)=>Number(b.status==='pendiente')-Number(a.status==='pendiente')).map(solicitud=>{
              const path = base + '/trip-requests/' + solicitud.id;
              return { id:solicitud.id,celdas:[solicitud.datos.reference,solicitud.datos.customer,
                <span className="estado-tabla" key="estado">{estadoSolicitud[solicitud.status]}</span>,
                ...(revisaSolicitudes ? [solicitud.email] : [])],
                etiqueta:'Abrir solicitud',controlId:'abrir-solicitud-'+solicitud.id,
                contenido:<article id={'solicitud-'+solicitud.id} tabIndex={-1}>
                {solicitud.encargado_nombre && <p>Encargado · {solicitud.encargado_nombre}</p>}
                {solicitud.reason && <p>Motivo {' · '}{solicitud.reason}</p>}
                <details><summary>Ver datos de la solicitud</summary><DatosDelViaje datos={solicitud.datos} /></details>
                {solicitud.source_trip_id && <ReferenciaViaje cargar={() => request(path + '/source', token)} />}
                {solicitud.history && <details><summary>Historial de la solicitud</summary>
                  <TablaRegistros nombre="Historial de la solicitud" columnas={['Acción','Fecha',
                    { titulo:'Actor',detalle:true },{ titulo:'Motivo',detalle:true }]}
                    filas={solicitud.history.map(entry=>({ id:entry.id,celdas:[entry.action.replaceAll('_',' '),
                      new Date(entry.created_at).toLocaleString('es-MX'),entry.email,entry.reason] }))} />
                </details>}
                {solicitud.trip_id && details.trips.some(trip => trip.id === solicitud.trip_id) &&
                  <p><button type="button" className="secondary" onClick={() => cambiarApartado('viajes', solicitud.trip_id!)}>
                    Ir al viaje aprobado</button></p>}
                {solicitud.puede_revisar && <RevisionSolicitud
                  key={solicitud.id + ':' + solicitud.version} inicial={solicitud.datos} puedeAprobar={solicitud.can_approve} puedeTomar={solicitud.puede_tomar}
                  encargado={details.role==='encargado'} catalogo={catalogoOperativo}
                  busy={busy} resolver={datos => run(() => write(path + '/review', { ...datos, version: solicitud.version }))} />}
                {solicitud.es_solicitante && details.permisos?.solicitarViajes && ['encargado','estibador'].includes(details.role) && ['devuelta','pendiente_correccion'].includes(solicitud.status) && (
                  captura === solicitud.id ? <Apertura catalogo={catalogoOperativo} key={solicitud.id} titulo="Reenviar solicitud" busy={busy}
                    inicial={solicitud.datos} camposExtra={elegirEncargado(solicitud.encargado_id ?? '')} volver={() => setCaptura(null)} enviar={enviarApertura(path, 'PATCH')} /> :
                    <button type="button" disabled={busy} onClick={() => abrirCaptura(solicitud.id)}>Corregir solicitud</button>
                )}
              </article> };
            })} />
            </>}
            {details.canManageTrips && apartado === 'administracion' && <>
              <Catalogos ruta={base+'/catalogo-operativo'} consultar={consultarGestion} />
              <ReporteNegocio ruta={base+'/reportes/operacion'} consultar={consultarGestion} />
              <ExpedienteFiscal ruta={base+'/expediente-fiscal'} consultar={consultarGestion} obtener={obtenerArchivo} />
              <details><summary>Historial de actividad</summary>
                <TablaRegistros nombre="Historial de actividad" columnas={['Acción','Fecha',
                  { titulo:'Actor',detalle:true },{ titulo:'Motivo',detalle:true }]}
                  filas={details.history.map(entry=>({ id:entry.id,celdas:[entry.action.replaceAll('_',' '),
                    new Date(entry.created_at).toLocaleString('es-MX'),entry.email,entry.details.reason] }))} />
              </details>
            </>}
          </>}
        </section>}
      </div>
    </>}
  </main>;
}
