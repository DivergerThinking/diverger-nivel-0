// Interfaz pública del contexto «prestamos»: lo único que pueden importar los demás (ADR 0003).
import type { FastifyPluginAsync } from "fastify";
import "../../lib/auth.js";
import type { OpcionesContexto } from "../../lib/datos.js";
import { devolverEquipo, listarEquipos, prestarEquipo } from "./prestamos.js";

export {
  devolverEquipo,
  listarEquipos,
  prestarEquipo,
  type EquipoLibre,
  type EquipoPrestado,
  type EstadoEquipo,
} from "./prestamos.js";

/** El cuerpo JSON de la petición; si está vacío o no es JSON, undefined, que se responde como datos que faltan. */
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
  // Sin cuerpo o con un cuerpo que no es JSON, la respuesta es la del contrato (400, «Faltan la persona o la fecha de
  // devolución») y no la de Fastify. Solo afecta a las rutas de este contexto.
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, cuerpo: string | Buffer, hecho) => {
    hecho(null, leerJson(cuerpo));
  });

  app.get("/api/equipos", () => listarEquipos(almacen));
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
