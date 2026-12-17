// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás contextos.
import type { FastifyPluginAsync } from "fastify";
import type { OpcionesContexto } from "../../lib/datos.js";
import { crearEquipo, ErrorDeEquipos } from "./equipos.js";

export { listarEquipos, obtenerEquipo, type Equipo, type EquipoGuardado } from "./equipos.js";

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.post("/api/equipos", async (request, reply) => {
    let equipo;
    try {
      equipo = await crearEquipo(almacen, request.body);
    } catch (error) {
      if (error instanceof ErrorDeEquipos) return reply.code(error.status).send({ error: error.message });
      throw error;
    }
    return reply.code(201).send(equipo);
  });
  return Promise.resolve();
};
