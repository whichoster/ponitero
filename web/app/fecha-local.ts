export function fechaLocal() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Mexico_City' }).format(new Date());
}
