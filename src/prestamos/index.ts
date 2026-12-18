// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás contextos.
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { devolverEquipo, listarEquipos, prestarEquipo } from "./prestamos.js";

export { devolverEquipo, listarEquipos, prestarEquipo, type EquipoConEstado, type Prestamo } from "./prestamos.js";

/** Rutas del contrato spec/contextos/prestamos/api.openapi.json. Todas piden la sesión iniciada (app/server.ts). */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.get("/api/equipos", async () => listarEquipos(almacen));
  app.post<{ Params: { id: string } }>("/api/equipos/:id/prestamo", async (request, reply) => {
    const resultado = await prestarEquipo(almacen, request.params.id, request.body);
    if (!resultado.ok) return reply.code(resultado.status).send({ error: resultado.error });
    return reply.code(201).send(resultado.equipo);
  });
  app.post<{ Params: { id: string } }>("/api/equipos/:id/devolucion", async (request, reply) => {
    const resultado = await devolverEquipo(almacen, request.params.id);
    if (!resultado.ok) return reply.code(resultado.status).send({ error: resultado.error });
    return reply.code(200).send(resultado.equipo);
  });
  return Promise.resolve();
};
