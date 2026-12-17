import type { Metadata } from 'next';
import { FormularioRestablecer } from './formulario';

export const metadata: Metadata = {
  title: 'Restablecer contraseña · ponitero',
  referrer: 'no-referrer',
};

export default function RestablecerContrasena() {
  return <FormularioRestablecer />;
}
