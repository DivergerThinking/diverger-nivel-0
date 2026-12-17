// Qué cuentas pueden usar las rutas del contexto. Una persona solo consigue un token para el cliente OAuth de la aplicación
// a través de ese cliente, que es de audiencia interna; una cuenta de servicio de cualquier proyecto de GCP, en cambio, puede
// pedir a Google un token de identidad con la audiencia que quiera. Por eso las cuentas de servicio solo entran si están en
// la lista de la variable de entorno CUENTAS_INVENTARIO (correos separados por comas, en infra/staging.tfvars), y sin ella
// no entra ninguna.

/** Si el correo es de una cuenta de servicio de Google (…@<proyecto>.iam.gserviceaccount.com y las de los dominios de Google). */
export function esCuentaDeServicio(email: string): boolean {
  return /[@.]gserviceaccount\.com$/i.test(email.trim());
}

/** Los correos de una lista separada por comas, sin espacios, en minúsculas y sin vacíos. */
export function cuentasDeLista(lista: string | undefined): Set<string> {
  return new Set(
    (lista ?? "")
      .split(",")
      .map((cuenta) => cuenta.trim().toLowerCase())
      .filter((cuenta) => cuenta !== ""),
  );
}

/** Si la cuenta puede usar la API: una persona siempre; una cuenta de servicio, solo si está en la lista del inventario. */
export function cuentaAutorizada(email: string, cuentasInventario: Set<string>): boolean {
  if (!esCuentaDeServicio(email)) return true;
  return cuentasInventario.has(email.trim().toLowerCase());
}
