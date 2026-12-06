// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás (ADR 0003 del harness).
// Ningún otro contexto depende de este.
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { devolverEquipo, ErrorDePrestamos, listarEquipos, prestarEquipo } from "./prestamos.js";

export { listarEquipos, type VistaDeEquipo } from "./prestamos.js";

export const INICIA_SESION = "Inicia sesión con Google.";

/** Rutas del contrato spec/contextos/prestamos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  // El servidor pide la sesión mirando la URL sin decodificar (app/server.ts), y el router sí la decodifica: con
  // «/%61pi/equipos» la ruta se alcanza sin pasar por esa comprobación. Por eso cada ruta del contexto exige aquí la
  // persona de la sesión, que solo pone el servidor tras verificar el token de Google.
  app.addHook("preHandler", (request, reply, done) => {
    if (!request.persona) {
      void reply.code(401).send({ error: INICIA_SESION });
      return;
    }
    done();
  });
  app.get("/api/equipos", () => listarEquipos(almacen));
  app.post<{ Params: { id: string } }>("/api/equipos/:id/prestamo", async (request, reply) => {
    try {
      const equipo = await prestarEquipo(almacen, request.params.id, request.body);
      reply.code(201);
      return equipo;
    } catch (error) {
      if (!(error instanceof ErrorDePrestamos)) throw error;
      reply.code(error.status);
      return { error: error.message };
    }
  });
  app.post<{ Params: { id: string } }>("/api/equipos/:id/devolucion", async (request, reply) => {
    try {
      return await devolverEquipo(almacen, request.params.id);
    } catch (error) {
      if (!(error instanceof ErrorDePrestamos)) throw error;
      reply.code(error.status);
      return { error: error.message };
    }
  });
  return Promise.resolve();
};
