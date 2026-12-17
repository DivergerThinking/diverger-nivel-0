// Qué cuentas pueden usar las rutas del contexto. Una persona solo consigue un token para el cliente OAuth de la aplicación
// a través de ese cliente, que es de audiencia interna; una cuenta de servicio de cualquier proyecto de GCP, en cambio, puede
// pedir a Google un token de identidad con la audiencia que quiera. Por eso una cuenta de servicio solo entra si es del
// proyecto de GCP donde corre la aplicación (las de validación del harness y las del propio proyecto: crearlas o actuar con
// ellas exige permisos en él) o si está en la lista de la variable de entorno CUENTAS_INVENTARIO (correos separados por
// comas, en infra/staging.tfvars). La de cualquier otro proyecto recibe lo mismo que una petición sin sesión.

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

/** Si el correo es de una cuenta de servicio creada en el proyecto de GCP «proyecto». */
export function esDelProyecto(email: string, proyecto: string | null): boolean {
  if (!proyecto) return false;
  return email.trim().toLowerCase().endsWith(`@${proyecto.trim().toLowerCase()}.iam.gserviceaccount.com`);
}

/**
 * Si la cuenta puede usar la API: una persona siempre; una cuenta de servicio, solo si está en la lista del inventario o es
 * del proyecto de la aplicación. El proyecto solo se pide cuando hace falta.
 */
export async function cuentaAutorizada(email: string, cuentasInventario: Set<string>, proyecto: () => Promise<string | null>): Promise<boolean> {
  if (!esCuentaDeServicio(email)) return true;
  if (cuentasInventario.has(email.trim().toLowerCase())) return true;
  return esDelProyecto(email, await proyecto());
}

const METADATOS_PROYECTO = "http://metadata.google.internal/computeMetadata/v1/project/project-id";

/**
 * El proyecto de GCP donde corre la aplicación: GOOGLE_CLOUD_PROJECT si está, si no el servidor de metadatos de Cloud Run.
 * Fuera de GCP, o si los metadatos no responden, null: entonces ninguna cuenta de servicio entra por su proyecto. Solo se
 * recuerda una respuesta buena; si falla, se vuelve a preguntar en la siguiente petición.
 */
export function proyectoDeGcp(entorno: string | undefined): () => Promise<string | null> {
  let conocido: string | null = entorno?.trim() ? entorno.trim() : null;
  return async () => {
    if (conocido) return conocido;
    try {
      const respuesta = await fetch(METADATOS_PROYECTO, { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(2000) });
      if (!respuesta.ok) return null;
      const proyecto = (await respuesta.text()).trim();
      conocido = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(proyecto) ? proyecto : null;
      return conocido;
    } catch {
      return null;
    }
  };
}
