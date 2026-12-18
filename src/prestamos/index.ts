// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás contextos.
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { listarEquipos } from "./prestamos.js";

export { listarEquipos, type EquipoConEstado, type Prestamo } from "./prestamos.js";

/** Rutas del contrato spec/contextos/prestamos/api.openapi.json. Todas piden la sesión iniciada (app/server.ts). */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.get("/api/equipos", async () => listarEquipos(almacen));
  return Promise.resolve();
};
