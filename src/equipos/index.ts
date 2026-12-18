// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás contextos.
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { crearEquipo } from "./equipos.js";

export { crearEquipo, listarEquipos, normalizarNombre, obtenerEquipo, type Equipo, type EquipoGuardado } from "./equipos.js";

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.post("/api/equipos", async (request, reply) => {
    const resultado = await crearEquipo(almacen, request.body);
    if (!resultado.ok) return reply.code(resultado.status).send({ error: resultado.error });
    return reply.code(201).send(resultado.equipo);
  });
  return Promise.resolve();
};
