// Inicio de sesión con Google (Google Identity Services): el frontend obtiene un token de
// identidad y el servidor lo verifica en cada petición a /api. Lo comparten app/ y los contextos.
//
// Qué cuentas de servicio entran se decide aquí, para todas las rutas, y no en cada contexto (harness#1433). Una persona
// solo consigue un token para la aplicación a través de su cliente OAuth, que es de audiencia interna. Una cuenta de
// servicio de cualquier proyecto de GCP, en cambio, puede pedir a Google un token con la audiencia que quiera, y el ID de
// cliente es público (/api/config). Por eso solo entran las del proyecto de la aplicación y las de la lista
// cuentas_de_servicio de infra/staging.tfvars.
import { GoogleAuth, OAuth2Client } from "google-auth-library";

export interface Persona {
  email: string;
  nombre: string;
}

/** Devuelve la persona del token, o null si el token no es válido. */
export type VerificarToken = (token: string) => Promise<Persona | null>;

declare module "fastify" {
  interface FastifyRequest {
    /** La persona que ha iniciado sesión; null en las rutas públicas. */
    persona: Persona | null;
  }
}

export interface OpcionesDeGoogle {
  /** Los correos de las cuentas de servicio de otros proyectos que pueden entrar, en minúsculas (cuentasDeLista). */
  cuentasDeServicio?: ReadonlySet<string>;
}

/** Los correos de una lista separada por comas, en minúsculas y sin vacíos. */
export function cuentasDeLista(lista: string | undefined): Set<string> {
  return new Set((lista ?? "").split(",").map((cuenta) => cuenta.trim().toLowerCase()).filter(Boolean));
}

/** Si el correo es de una cuenta de servicio de Google: las de un proyecto y las que crea Google, como la de Compute Engine. */
const esCuentaDeServicio = (email: string) => /[@.]gserviceaccount\.com$/.test(email);

export function verificadorGoogle(clientId: string, { cuentasDeServicio = new Set() }: OpcionesDeGoogle = {}): VerificarToken {
  const cliente = new OAuth2Client();
  let proyecto: string | null = null;
  const entra = async (email: string): Promise<boolean> => {
    if (!esCuentaDeServicio(email) || cuentasDeServicio.has(email)) return true;
    // El proyecto donde corre la aplicación, que en Cloud Run dan los metadatos. Si no se sabe, solo vale la lista. Cada
    // intento usa un GoogleAuth nuevo: uno que falla repite su fallo hasta que se reinicia el servicio.
    proyecto ??= await new GoogleAuth().getProjectId().catch(() => null);
    if (proyecto && email.endsWith(`@${proyecto}.iam.gserviceaccount.com`)) return true;
    console.warn(`La cuenta de servicio ${email} no puede entrar. Si es de un sistema que usa la aplicación, añádela a ` +
      "cuentas_de_servicio en infra/staging.tfvars y aplica la infraestructura.");
    return false;
  };
  return async (token) => {
    try {
      const ticket = await cliente.verifyIdToken({ idToken: token, audience: clientId });
      const datos = ticket.getPayload();
      if (!datos?.email || datos.email_verified !== true || !(await entra(datos.email.toLowerCase()))) return null;
      return { email: datos.email, nombre: datos.name ?? datos.email };
    } catch {
      return null;
    }
  };
}

/** Token de la cabecera «Authorization: Bearer <token>», o null. */
export function tokenDeCabecera(cabecera: string | undefined): string | null {
  const encontrado = /^Bearer (\S+)$/.exec(cabecera ?? "");
  return encontrado?.[1] ?? null;
}
