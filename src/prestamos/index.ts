// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { listarEquipos } from "./prestamos.js";

export { listarEquipos, type EstadoEquipo } from "./prestamos.js";

/**
 * Rutas del contrato spec/contextos/prestamos/api.openapi.json. El token lo comprueba app/server.ts, que deja la persona en
 * la petición. Todas estas rutas la exigen además aquí (HU-ACC-03): el servidor decide si pide sesión con la URL tal como
 * llega, y el router la decodifica antes de buscar la ruta. Así, «/%61pi/equipos» se saltaría el servidor y llegaría
 * igualmente a GET /api/equipos.
 */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.addHook("onRequest", (request, reply, hecho) => {
    if (request.persona) {
      hecho();
      return;
    }
    void reply.code(401).send({ error: "Inicia sesión con Google." });
  });
  app.get("/api/equipos", () => listarEquipos(almacen));
  return Promise.resolve();
};
