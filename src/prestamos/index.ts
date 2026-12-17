// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import type { OpcionesContexto } from "../../lib/datos.js";
import { listarEquipos, prestarEquipo, PrestamoRechazado } from "./prestamos.js";

export { listarEquipos, prestarEquipo, type Equipo, type EquipoPrestado } from "./prestamos.js";

export const SIN_SESION = "Inicia sesión con Google.";

/**
 * Rutas del contrato spec/contextos/prestamos/api.openapi.json. La sesión la comprueba app/server.ts; además, ninguna ruta
 * de este contexto responde sin la persona de la sesión, aunque la URL llegue escrita de otra forma (por ejemplo,
 * «/%61pi/equipos») y el hook global no la reconozca como de la API.
 */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.addHook("onRequest", (request, reply, done) => {
    if (!request.persona) {
      void reply.code(401).send({ error: SIN_SESION });
      return;
    }
    done();
  });
  app.get("/api/equipos", () => listarEquipos(almacen));
  app.post<{ Params: { id: string } }>("/api/equipos/:id/prestamo", async (request, reply) => {
    const respuesta = await prestarEquipo(almacen, request.params.id, request.body).then(
      (equipo) => ({ status: 201, cuerpo: equipo }),
      (error: unknown) => {
        if (error instanceof PrestamoRechazado) return { status: error.status, cuerpo: { error: error.message } };
        throw error;
      },
    );
    return reply.code(respuesta.status).send(respuesta.cuerpo);
  });
  return Promise.resolve();
};
