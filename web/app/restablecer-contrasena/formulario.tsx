'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function FormularioRestablecer() {
  const tokenHash = useRef('');
  const [listo, setListo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (window.location.hash) {
      tokenHash.current = new URLSearchParams(window.location.hash.slice(1)).get('token_hash') ?? '';
      window.history.replaceState(null, '', window.location.pathname);
    }
    setListo(true);
  }, []);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!tokenHash.current || ocupado) return;
    const datos = new FormData(evento.currentTarget);
    const password = String(datos.get('password') ?? '');
    setError('');
    if (password !== datos.get('confirmacion')) {
      setError('Las contraseñas deben coincidir.');
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError('La contraseña supera la longitud máxima permitida.');
      return;
    }

    setOcupado(true);
    try {
      const respuesta = await fetch(api + '/auth/password-recovery/confirm', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ tokenHash:tokenHash.current, password }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok) {
        if (respuesta.status === 400) tokenHash.current = '';
        setError(resultado.message ?? 'No se pudo actualizar la contraseña.');
        return;
      }
      tokenHash.current = '';
      setAviso(resultado.message);
    } catch {
      setError('No se pudo conectar. Intenta de nuevo o solicita otro enlace.');
    } finally {
      setOcupado(false);
    }
  }

  return <main>
    <header><strong>ponitero</strong></header>
    <section className="panel login">
      <h1>Restablecer contraseña</h1>
      {error && <p role="alert">{error}</p>}
      {aviso && <p role="status">{aviso}</p>}
      {listo && tokenHash.current && <form onSubmit={guardar}>
        <label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
        <label>Confirmar contraseña<input name="confirmacion" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
        <button disabled={ocupado}>Guardar nueva contraseña</button>
      </form>}
      {listo && !tokenHash.current && !error && !aviso && <p>Abre el enlace que recibiste por correo o solicita uno nuevo desde el inicio de sesión.</p>}
      <Link href="/">Volver a iniciar sesión</Link>
    </section>
  </main>;
}
