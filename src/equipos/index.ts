// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { crearEquipo, listarEquipos, NombreFaltante, NombreRepetido } from "./equipos.js";

export { crearEquipo, listarEquipos, type Equipo } from "./equipos.js";

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. La sesión la comprueba el servidor antes de llegar aquí. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  app.get("/api/equipos", () => listarEquipos(almacen));

  app.post("/api/equipos", async (peticion, respuesta) => {
    const cuerpo = peticion.body;
    const nombre = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { nombre?: unknown }).nombre : undefined;
    try {
      const equipo = await crearEquipo(almacen, nombre);
      return await respuesta.code(201).send(equipo);
    } catch (motivo) {
      if (motivo instanceof NombreFaltante) return respuesta.code(400).send({ error: motivo.message });
      if (motivo instanceof NombreRepetido) return respuesta.code(409).send({ error: motivo.message });
      throw motivo;
    }
  });
  return Promise.resolve();
};
