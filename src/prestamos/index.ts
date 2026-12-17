// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import type { OpcionesContexto } from "../../lib/datos.js";
import { cuentaAutorizada, cuentasDeLista, proyectoDeGcp } from "./cuentas.js";
import { devolverEquipo, listarEquipos, prestarEquipo, PrestamoRechazado } from "./prestamos.js";

export { devolverEquipo, listarEquipos, prestarEquipo, type Equipo, type EquipoLibre, type EquipoPrestado } from "./prestamos.js";

export const SIN_SESION = "Inicia sesión con Google.";

/** La respuesta de la operación: su código de éxito con el equipo, o el código y el mensaje del rechazo. */
function responder<T>(operacion: Promise<T>, exito: number): Promise<{ status: number; cuerpo: T | { error: string } }> {
  return operacion.then(
    (equipo) => ({ status: exito, cuerpo: equipo }),
    (error: unknown) => {
      if (error instanceof PrestamoRechazado) return { status: error.status, cuerpo: { error: error.message } };
      throw error;
    },
  );
}

/**
 * Rutas del contrato spec/contextos/prestamos/api.openapi.json. La sesión la comprueba app/server.ts; además, ninguna ruta
 * de este contexto responde sin la persona de la sesión, aunque la URL llegue escrita de otra forma (por ejemplo,
 * «/%61pi/equipos») y el hook global no la reconozca como de la API. Una cuenta de servicio que no es del proyecto de la
 * aplicación ni está en CUENTAS_INVENTARIO (ver cuentas.ts) recibe lo mismo que una petición sin sesión: el contrato solo
 * tiene el 401.
 */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  const cuentasInventario = cuentasDeLista(process.env.CUENTAS_INVENTARIO);
  const proyecto = proyectoDeGcp(process.env.GOOGLE_CLOUD_PROJECT);
  app.addHook("onRequest", async (request, reply) => {
    if (!request.persona || !(await cuentaAutorizada(request.persona.email, cuentasInventario, proyecto))) {
      return reply.code(401).send({ error: SIN_SESION });
    }
  });
  app.get("/api/equipos", () => listarEquipos(almacen));
  app.post<{ Params: { id: string } }>("/api/equipos/:id/prestamo", async (request, reply) => {
    const respuesta = await responder(prestarEquipo(almacen, request.params.id, request.body), 201);
    return reply.code(respuesta.status).send(respuesta.cuerpo);
  });
  app.post<{ Params: { id: string } }>("/api/equipos/:id/devolucion", async (request, reply) => {
    const respuesta = await responder(devolverEquipo(almacen, request.params.id), 200);
    return reply.code(respuesta.status).send(respuesta.cuerpo);
  });
  return Promise.resolve();
};
