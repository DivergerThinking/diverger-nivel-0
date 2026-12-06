import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { rutas as rutasDeEquipos } from "../equipos/index.js";
import { listarEquipos, rutas } from "./index.js";
import { esFechaDeDevolucionValida, PRESTAMOS_ACTIVOS } from "./prestamos.js";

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

describe("POST /api/equipos/{id}/prestamo (HU-PRE-01)", () => {
  const prestar = (id: string, payload?: object, headers: Record<string, string> = CON_SESION) =>
    app.inject({ method: "POST", url: `/api/equipos/${id}/prestamo`, headers, ...(payload ? { payload } : {}) });
  const vista = async (id: string) =>
    (await app.inject({ url: "/api/equipos", headers: CON_SESION })).json<{ id: string }[]>().find((e) => e.id === id);

  it("presta un equipo libre a Ana Pérez hasta el 2099-11-20: 201 con prestado true y la lista lo enseña", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    const esperado = { id: portatil, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };
    expect(respuesta.json()).toEqual(esperado);
    expect(await vista(portatil)).toEqual(esperado);
  });

  it("acepta una fecha de devolución pasada y la devuelve igual: 2020-01-15", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez", devolucion: "2020-01-15" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toMatchObject({ prestado: true, persona: "Ana Pérez", devolucion: "2020-01-15" });
    expect(await vista(portatil)).toMatchObject({ prestado: true, persona: "Ana Pérez", devolucion: "2020-01-15" });
  });

  it("con una fecha que no existe (2026-02-30) responde 400 «La fecha de devolución no es válida» y el equipo sigue libre", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez", devolucion: "2026-02-30" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
    expect(await vista(portatil)).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
  });

  it.each(["20-11-2099", "2099/11/20", "2099-13-01", "mañana"])("con la fecha %s responde 400 «La fecha de devolución no es válida»", async (devolucion) => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez", devolucion });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
  });

  it("sin persona responde 400 «Faltan la persona o la fecha de devolución»", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
    expect(await vista(portatil)).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
  });

  it("con la persona en blanco responde 400 «Faltan la persona o la fecha de devolución»", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "   ", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
  });

  it("sin fecha de devolución responde 400 «Faltan la persona o la fecha de devolución» y el equipo sigue libre", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
    expect(await vista(portatil)).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
  });

  it("sin cuerpo responde 400 «Faltan la persona o la fecha de devolución»", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil);
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
  });

  it("prestar un equipo prestado responde 409 «El equipo ya está prestado» y sigue prestado a Ana Pérez", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await prestar(portatil, { persona: "Luis Gómez", devolucion: "2099-12-01" });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo ya está prestado" });
    expect(await vista(portatil)).toMatchObject({ prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });

  it("dos préstamos a la vez del mismo equipo: solo uno sale bien y el otro responde 409", async () => {
    const portatil = await alta("Portátil 07");
    const respuestas = await Promise.all([
      prestar(portatil, { persona: "Ana Pérez", devolucion: "2099-11-20" }),
      prestar(portatil, { persona: "Luis Gómez", devolucion: "2099-12-01" }),
    ]);
    expect(respuestas.map((r) => r.statusCode).sort((a, b) => a - b)).toEqual([201, 409]);
  });

  it("un equipo que no existe responde 404 «No existe el equipo»", async () => {
    const respuesta = await prestar("no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("un equipo que no existe responde 404 aunque falten los datos", async () => {
    const respuesta = await prestar("no-existe");
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("sin sesión responde 401 «Inicia sesión con Google.» y no presta el equipo", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil, { persona: "Ana Pérez", devolucion: "2099-11-20" }, {});
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await vista(portatil)).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
  });
});

describe("POST /api/equipos/{id}/devolucion (HU-PRE-02)", () => {
  const devolver = (id: string, headers: Record<string, string> = CON_SESION) =>
    app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion`, headers });
  const prestar = (id: string) =>
    app.inject({ method: "POST", url: `/api/equipos/${id}/prestamo`, headers: CON_SESION, payload: { persona: "Ana Pérez", devolucion: "2099-11-20" } });
  const vista = async (id: string) =>
    (await app.inject({ url: "/api/equipos", headers: CON_SESION })).json<{ id: string }[]>().find((e) => e.id === id);

  it("apunta la devolución de un equipo prestado a Ana Pérez: 200 con prestado false y la lista lo enseña libre", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil);
    const respuesta = await devolver(portatil);
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
    expect(await vista(portatil)).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
  });

  it("un equipo devuelto se puede volver a prestar", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil);
    await devolver(portatil);
    expect((await prestar(portatil)).statusCode).toBe(201);
  });

  it("devolver un equipo libre responde 409 «El equipo no está prestado»", async () => {
    const proyector = await alta("Proyector sala 2");
    const respuesta = await devolver(proyector);
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo no está prestado" });
    expect(await vista(proyector)).toEqual({ id: proyector, nombre: "Proyector sala 2", prestado: false });
  });

  it("dos devoluciones a la vez del mismo equipo: solo una sale bien y la otra responde 409", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil);
    const respuestas = await Promise.all([devolver(portatil), devolver(portatil)]);
    expect(respuestas.map((r) => r.statusCode).sort((a, b) => a - b)).toEqual([200, 409]);
  });

  it("un equipo que no existe responde 404 «No existe el equipo»", async () => {
    const respuesta = await devolver("no-existe");
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("sin sesión responde 401 «Inicia sesión con Google.» y el equipo sigue prestado", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil);
    const respuesta = await devolver(portatil, {});
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await vista(portatil)).toMatchObject({ prestado: true, persona: "Ana Pérez" });
  });
});

describe("esFechaDeDevolucionValida", () => {
  it.each(["2099-11-20", "2020-01-15", "2028-02-29"])("%s es una fecha válida", (fecha) => {
    expect(esFechaDeDevolucionValida(fecha)).toBe(true);
  });

  it.each(["2026-02-30", "2027-02-29", "2099-00-10", "2099-11-31", "2099-1-5", "", "2099-11-20T00:00"])("%s no es una fecha válida", (fecha) => {
    expect(esFechaDeDevolucionValida(fecha)).toBe(false);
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
