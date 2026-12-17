// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import type { OpcionesContexto } from "../../lib/datos.js";
import { AltaRechazada, crearEquipo } from "./equipos.js";

export { crearEquipo, listarEquipos, obtenerEquipo, type Equipo, type EquipoCreado } from "./equipos.js";

/** El nombre del cuerpo de la petición, si el cuerpo es un objeto; si no, undefined. */
function nombreDe(cuerpo: unknown): unknown {
  return cuerpo !== null && typeof cuerpo === "object" ? (cuerpo as { nombre?: unknown }).nombre : undefined;
}

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.post("/api/equipos", async (request, reply) => {
    const respuesta = await crearEquipo(almacen, nombreDe(request.body)).then(
      (equipo) => ({ status: 201, cuerpo: equipo }),
      (error: unknown) => {
        if (error instanceof AltaRechazada) return { status: error.status, cuerpo: { error: error.message } };
        throw error;
      },
    );
    return reply.code(respuesta.status).send(respuesta.cuerpo);
  });
  return Promise.resolve();
};
