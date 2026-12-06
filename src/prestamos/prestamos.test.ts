import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { rutas as rutasDeEquipos } from "../equipos/index.js";
import { listarEquipos, rutas } from "./index.js";
import { PRESTAMOS_ACTIVOS } from "./prestamos.js";

const TECNICO = { email: "it@example.com", nombre: "Técnico de IT" };
// Solo «token-verificado» es un token de Google con el correo verificado y emitido para el cliente de la aplicación.
const verificarToken = (token: string) => Promise.resolve(token === "token-verificado" ? TECNICO : null);
const CON_SESION = { authorization: "Bearer token-verificado" };

let almacen: Almacen;
let app: FastifyInstance;

beforeEach(async () => {
  almacen = almacenEnMemoria();
  app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutasDeEquipos, rutas] });
});

afterEach(async () => {
  await app.close();
});

const alta = async (nombre: string) =>
  (await app.inject({ method: "POST", url: "/api/equipos", headers: CON_SESION, payload: { nombre } })).json<{ id: string }>().id;

describe("GET /api/equipos (HU-API-01)", () => {
  it("con la sesión de Google iniciada, ve la lista de equipos", async () => {
    await alta("Portátil 07");
    await alta("Proyector sala 2");
    const respuesta = await app.inject({ url: "/api/equipos", headers: CON_SESION });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: expect.any(String) as string, nombre: "Portátil 07", prestado: false },
      { id: expect.any(String) as string, nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin sesión no ve ningún equipo: responde 401 «Inicia sesión con Google.»", async () => {
    await alta("Portátil 07");
    const respuesta = await app.inject({ url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token que Google no verifica tampoco ve ningún equipo", async () => {
    await alta("Portátil 07");
    const respuesta = await app.inject({ url: "/api/equipos", headers: { authorization: "Bearer token-sin-verificar" } });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it.each(["/%61pi/equipos", "/%61%70%69/equipos", "/api/%65quipos"])(
    "sin sesión tampoco ve ningún equipo con la ruta codificada %s: responde 401",
    async (url) => {
      const portatil = await alta("Portátil 07");
      await almacen.guardar(PRESTAMOS_ACTIVOS, portatil, { idEquipo: portatil, persona: "Ana Pérez", devolucion: "2099-11-20" });
      const respuesta = await app.inject({ url });
      expect(respuesta.statusCode).toBe(401);
      expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
      expect(respuesta.body).not.toContain("Ana Pérez");
    },
  );

  it("las rutas del contexto exigen la persona de la sesión aunque el servidor no la compruebe", async () => {
    const solo = Fastify();
    solo.decorateRequest("persona", null);
    await solo.register(rutas, { almacen });
    try {
      const respuesta = await solo.inject({ url: "/api/equipos" });
      expect(respuesta.statusCode).toBe(401);
      expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    } finally {
      await solo.close();
    }
  });

  it("sin equipos dados de alta responde una lista vacía", async () => {
    const respuesta = await app.inject({ url: "/api/equipos", headers: CON_SESION });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([]);
  });
});

describe("listarEquipos", () => {
  it("enseña los prestados con la persona y la fecha de devolución, y los libres sin ellas", async () => {
    const portatil = await alta("Portátil 07");
    const proyector = await alta("Proyector sala 2");
    await almacen.guardar(PRESTAMOS_ACTIVOS, portatil, { idEquipo: portatil, persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await listarEquipos(almacen)).toEqual([
      { id: portatil, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: proyector, nombre: "Proyector sala 2", prestado: false },
    ]);
  });
});
