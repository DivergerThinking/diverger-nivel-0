import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo, rutas as rutasDeEquipos } from "../equipos/index.js";
import { devolverEquipo, listarEquipos, prestarEquipo, rutas } from "./index.js";
import { PRESTAMOS, type PrestamoActivo } from "./prestamos.js";

const PORTATIL = "11111111-1111-4111-8111-111111111111";
const PROYECTOR = "22222222-2222-4222-8222-222222222222";
const IT = { email: "it@example.com", nombre: "IT" };
const verificarToken = (token: string) => Promise.resolve(token === "token-de-it" ? IT : null);

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function conEquipos(): Promise<Almacen> {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Proyector sala 2" }, () => PROYECTOR);
  await crearEquipo(almacen, { nombre: "Portátil 07" }, () => PORTATIL);
  return almacen;
}

async function servidor(almacen: Almacen): Promise<FastifyInstance> {
  app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutasDeEquipos, rutas] });
  return app;
}

describe("GET /api/equipos", () => {
  it("con la sesión de «it@example.com» da los equipos de la oficina, ordenados por nombre", async () => {
    const respuesta = await (await servidor(await conEquipos())).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-de-it" },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: PORTATIL, nombre: "Portátil 07", prestado: false },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin sesión responde 401 «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await (await servidor(await conEquipos())).inject({ url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token no válido responde 401 «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await (await servidor(await conEquipos())).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-malo" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("sin equipos da una lista vacía", async () => {
    const respuesta = await (await servidor(almacenEnMemoria())).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-de-it" },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([]);
  });
});

describe("ver los equipos de la oficina (HU-EQU-02)", () => {
  it("con un token válido y «Portátil 07» sin prestar, responde 200 con su id, nombre y prestado: false, sin persona ni devolucion", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Portátil 07" }, () => PORTATIL);
    const respuesta = await (await servidor(almacen)).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-de-it" },
    });
    expect(respuesta.statusCode).toBe(200);
    const [portatil] = respuesta.json<Record<string, unknown>[]>();
    expect(portatil).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: false });
    expect(portatil).not.toHaveProperty("persona");
    expect(portatil).not.toHaveProperty("devolucion");
  });
});

describe("ver quién tiene cada equipo (HU-PRE-03)", () => {
  it("criterio 2: con «Portátil 07» prestado a «Ana Pérez» hasta «2099-11-20», responde 200 con prestado: true, persona y devolucion", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await (await servidor(almacen)).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-de-it" },
    });
    expect(respuesta.statusCode).toBe(200);
    const equipos = respuesta.json<Record<string, unknown>[]>();
    expect(equipos.find((e) => e.nombre === "Portátil 07")).toEqual({
      id: PORTATIL,
      nombre: "Portátil 07",
      prestado: true,
      persona: "Ana Pérez",
      devolucion: "2099-11-20",
    });
  });

  it("criterio 3: «Proyector sala 2» sin prestar va con prestado: false, sin persona ni devolucion", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await (await servidor(almacen)).inject({
      url: "/api/equipos",
      headers: { authorization: "Bearer token-de-it" },
    });
    const proyector = respuesta.json<Record<string, unknown>[]>().find((e) => e.nombre === "Proyector sala 2");
    expect(proyector).toEqual({ id: PROYECTOR, nombre: "Proyector sala 2", prestado: false });
    expect(proyector).not.toHaveProperty("persona");
    expect(proyector).not.toHaveProperty("devolucion");
  });
});

async function prestar(almacen: Almacen, id: string, cuerpo: unknown, token = "token-de-it") {
  return (await servidor(almacen)).inject({
    method: "POST",
    url: `/api/equipos/${id}/prestamo`,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: cuerpo === undefined ? "" : JSON.stringify(cuerpo),
  });
}

describe("apuntar un préstamo (HU-PRE-01)", () => {
  it("criterio 2: presta «Portátil 07» a «Ana Pérez» hasta el 2099-11-20 y responde 201 con el equipo prestado", async () => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await listarEquipos(almacen)).toContainEqual({
      id: PORTATIL,
      nombre: "Portátil 07",
      prestado: true,
      persona: "Ana Pérez",
      devolucion: "2099-11-20",
    });
  });

  it("criterio 3: acepta una fecha pasada y la devuelve igual", async () => {
    const respuesta = await prestar(await conEquipos(), PORTATIL, { persona: "Ana Pérez", devolucion: "2020-01-15" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toMatchObject({ prestado: true, devolucion: "2020-01-15" });
  });

  it("criterio 5: si ya está prestado responde 409 «El equipo ya está prestado» y el préstamo anterior no cambia", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Luis Gil", devolucion: "2099-12-01" });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo ya está prestado" });
    expect(await almacen.obtener(PRESTAMOS, PORTATIL)).toEqual({ equipo: PORTATIL, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });

  it("dos préstamos a la vez del mismo equipo: solo se guarda uno y el otro recibe 409", async () => {
    const almacen = await conEquipos();
    const conSesion = await servidor(almacen);
    const peticion = (persona: string) =>
      conSesion.inject({
        method: "POST",
        url: `/api/equipos/${PORTATIL}/prestamo`,
        headers: { authorization: "Bearer token-de-it" },
        payload: { persona, devolucion: "2099-11-20" },
      });
    const codigos = (await Promise.all([peticion("Ana Pérez"), peticion("Luis Gil")])).map((r) => r.statusCode).sort();
    expect(codigos).toEqual([201, 409]);
  });

  it.each([
    ["sin cuerpo", undefined],
    ["sin persona", { devolucion: "2099-11-20" }],
    ["sin devolución", { persona: "Ana Pérez" }],
    ["con la persona en blanco", { persona: "   ", devolucion: "2099-11-20" }],
    ["con la devolución vacía", { persona: "Ana Pérez", devolucion: "" }],
    ["con la persona que no es un texto", { persona: 7, devolucion: "2099-11-20" }],
  ])("%s responde 400 «Faltan la persona o la fecha de devolución» y no guarda nada", async (_caso, cuerpo) => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, cuerpo);
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });

  it.each(["2099-02-30", "20/11/2099", "2099-13-01", "mañana"])("con la fecha «%s» responde 400 «La fecha de devolución no es válida»", async (devolucion) => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Ana Pérez", devolucion });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });

  it("los datos que faltan se comprueban antes que la fecha y que el equipo", async () => {
    const respuesta = await prestar(await conEquipos(), "no-existe", { devolucion: "no es fecha" });
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
  });

  it("un equipo que no existe responde 404 «No existe el equipo»", async () => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, "33333333-3333-4333-8333-333333333333", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });

  it("sin sesión responde 401 «Inicia sesión con Google.» y no guarda nada", async () => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" }, "token-malo");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });
});

describe("rechazar un préstamo con datos incorrectos (HU-PRE-04)", () => {
  const SIN_PRESTAR = { id: PORTATIL, nombre: "Portátil 07", prestado: false };

  it.each([
    ["criterio 3: sin persona", { devolucion: "2099-11-20" }],
    ["criterio 4: sin fecha de devolución", { persona: "Ana Pérez" }],
  ])("%s responde 400 «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar", async (_caso, cuerpo) => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, cuerpo);
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
    expect(await listarEquipos(almacen)).toContainEqual(SIN_PRESTAR);
  });

  it("criterio 5: con la fecha «2026-02-30» responde 400 «La fecha de devolución no es válida» y «Portátil 07» sigue sin prestar", async () => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2026-02-30" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
    expect(await listarEquipos(almacen)).toContainEqual(SIN_PRESTAR);
  });

  it("criterio 6: POST /api/equipos/no-existe/prestamo responde 404 «No existe el equipo»", async () => {
    const almacen = await conEquipos();
    const respuesta = await prestar(almacen, "no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });

  it("después de un préstamo rechazado, el mismo préstamo con los datos completos se apunta", async () => {
    const almacen = await conEquipos();
    expect((await prestar(almacen, PORTATIL, { persona: "", devolucion: "2099-11-20" })).statusCode).toBe(400);
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    expect(await listarEquipos(almacen)).toContainEqual({ ...SIN_PRESTAR, prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });
});

async function devolver(almacen: Almacen, id: string, token = "token-de-it") {
  return (await servidor(almacen)).inject({
    method: "POST",
    url: `/api/equipos/${id}/devolucion`,
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("apuntar una devolución (HU-PRE-02)", () => {
  it("criterio 2: con «Portátil 07» prestado a «Ana Pérez», responde 200 con id, nombre y prestado: false", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await devolver(almacen, PORTATIL);
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: false });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
    const portatil = (await listarEquipos(almacen)).find((e) => e.id === PORTATIL);
    expect(portatil).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: false });
    expect(portatil).not.toHaveProperty("persona");
    expect(portatil).not.toHaveProperty("devolucion");
  });

  it("después de devolverlo se puede prestar a otra persona", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    await devolver(almacen, PORTATIL);
    const respuesta = await prestar(almacen, PORTATIL, { persona: "Luis Gil", devolucion: "2099-12-01" });
    expect(respuesta.statusCode).toBe(201);
  });

  it("criterio 3: con «Portátil 07» sin prestar, responde 409 «El equipo no está prestado» y sigue sin prestar", async () => {
    const almacen = await conEquipos();
    const respuesta = await devolver(almacen, PORTATIL);
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo no está prestado" });
    expect(await listarEquipos(almacen)).toContainEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: false });
    expect(await almacen.listar(PRESTAMOS)).toEqual([]);
  });

  it("criterio 4: el id «no-existe» responde 404 «No existe el equipo»", async () => {
    const respuesta = await devolver(await conEquipos(), "no-existe");
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("criterio 5: dos devoluciones del mismo equipo: la segunda recibe 409 «El equipo no está prestado»", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect((await devolver(almacen, PORTATIL)).statusCode).toBe(200);
    const segunda = await devolver(almacen, PORTATIL);
    expect(segunda.statusCode).toBe(409);
    expect(segunda.json()).toEqual({ error: "El equipo no está prestado" });
  });

  it("sin sesión responde 401 «Inicia sesión con Google.» y el equipo sigue prestado", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await devolver(almacen, PORTATIL, "token-malo");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await almacen.obtener(PRESTAMOS, PORTATIL)).toEqual({ equipo: PORTATIL, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });
});

describe("devolverEquipo", () => {
  it("borra el préstamo activo y da el equipo sin prestar", async () => {
    const almacen = await conEquipos();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await devolverEquipo(almacen, PORTATIL)).toEqual({ ok: true, equipo: { id: PORTATIL, nombre: "Portátil 07", prestado: false } });
    expect(await almacen.obtener(PRESTAMOS, PORTATIL)).toBeUndefined();
  });
});

describe("prestarEquipo", () => {
  it("guarda la persona sin espacios en los bordes y la fecha igual que llega", async () => {
    const almacen = await conEquipos();
    const resultado = await prestarEquipo(almacen, PORTATIL, { persona: "  Ana Pérez ", devolucion: "2099-11-20" });
    expect(resultado).toEqual({
      ok: true,
      equipo: { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
  });
});

describe("listarEquipos", () => {
  it("junta los equipos con los préstamos activos: el prestado lleva su persona y su devolución", async () => {
    const almacen = await conEquipos();
    await almacen.guardar(PRESTAMOS, PORTATIL, { equipo: PORTATIL, persona: "Ana Pérez", devolucion: "2099-11-20" } satisfies PrestamoActivo);
    expect(await listarEquipos(almacen)).toEqual([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]);
  });
});
