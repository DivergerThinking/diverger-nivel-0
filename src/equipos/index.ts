// Interfaz pública del contexto «equipos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { crearEquipo } from "./equipos.js";

export { crearEquipo, listarEquipos, obtenerEquipo, type Equipo, type EquipoCreado } from "./equipos.js";

/** El cuerpo JSON de la petición; si está vacío o no es JSON, undefined, que se responde como nombre que falta. */
function leerJson(cuerpo: string | Buffer): unknown {
  const texto = typeof cuerpo === "string" ? cuerpo : cuerpo.toString("utf8");
  if (texto.trim() === "") return undefined;
  try {
    const valor: unknown = JSON.parse(texto);
    return valor;
  } catch {
    return undefined;
  }
}

/** Rutas del contrato spec/contextos/equipos/api.openapi.json. */
export const rutas: FastifyPluginAsync<OpcionesContexto> = (app, { almacen }) => {
  // Sin cuerpo o con un cuerpo que no es JSON, la respuesta es la del contrato (400, «Falta el nombre del equipo») y no
  // la de Fastify. Solo afecta a las rutas de este contexto.
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, cuerpo: string | Buffer, hecho) => {
    hecho(null, leerJson(cuerpo));
  });

  app.post("/api/equipos", async (request, reply) => {
    const resultado = await crearEquipo(almacen, request.body);
    if (!resultado.ok) return reply.code(resultado.status).send({ error: resultado.error });
    return reply.code(201).send(resultado.equipo);
  });
  return Promise.resolve();
};
