// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás (ADR 0003 del harness).
// «préstamos» la usa para comprobar que un equipo existe y para listar los equipos con su nombre.
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { crearEquipo, ErrorDeEquipos } from "./equipos.js";

export { listarEquipos, normalizarNombre, obtenerEquipo, type Equipo, type EquipoCreado } from "./equipos.js";

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.post("/api/equipos", async (request, reply) => {
    try {
      const equipo = await crearEquipo(almacen, request.body);
      reply.code(201);
      return equipo;
    } catch (error) {
      if (!(error instanceof ErrorDeEquipos)) throw error;
      reply.code(error.status);
      return { error: error.message };
    }
  });
  return Promise.resolve();
};
