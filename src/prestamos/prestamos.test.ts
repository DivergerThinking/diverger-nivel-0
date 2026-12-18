import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo } from "../equipos/index.js";
import { devolverEquipo, listarEquipos, prestarEquipo, rutas, type Prestamo } from "./index.js";
import { esFechaValida } from "./prestamos.js";

const ANA = { email: "ana@example.com", nombre: "Ana" };
const verificarToken = (token: string) => Promise.resolve(token === "token-bueno" ? ANA : null);
const headers = { authorization: "Bearer token-bueno" };

async function conEquipos(): Promise<Almacen> {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Proyector sala 2" });
  await crearEquipo(almacen, { nombre: "Portátil 07" });
  const prestamo: Prestamo = { id: "portátil 07", persona: "Ana Pérez", devolucion: "2099-11-20" };
  await almacen.guardar("prestamos", prestamo.id, prestamo);
  return almacen;
}

describe("listarEquipos", () => {
  it("compone los equipos con su estado: los prestados con persona y devolución, los libres sin ellas", async () => {
    expect(await listarEquipos(await conEquipos())).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin equipos, devuelve una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });
});

describe("esFechaValida", () => {
  it("acepta fechas AAAA-MM-DD que existen, futuras o pasadas", () => {
    expect(esFechaValida("2099-11-20")).toBe(true);
    expect(esFechaValida("2020-01-15")).toBe(true);
    expect(esFechaValida("2024-02-29")).toBe(true);
  });

  it("rechaza fechas que no existen o con otro formato", () => {
    expect(esFechaValida("2026-02-30")).toBe(false);
    expect(esFechaValida("2025-02-29")).toBe(false);
    expect(esFechaValida("2099-13-01")).toBe(false);
    expect(esFechaValida("20/11/2099")).toBe(false);
    expect(esFechaValida("2099-1-5")).toBe(false);
  });
});

describe("prestarEquipo", () => {
  async function conPortatilLibre(): Promise<Almacen> {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Portátil 07" });
    return almacen;
  }

  it("presta un equipo libre y queda prestado en la lista", async () => {
    const almacen = await conPortatilLibre();
    const resultado = await prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(resultado).toEqual({
      ok: true,
      equipo: { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
    expect(await listarEquipos(almacen)).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    ]);
  });

  it("acepta una fecha de devolución pasada y la guarda igual", async () => {
    const resultado = await prestarEquipo(await conPortatilLibre(), "portátil 07", { persona: "Ana Pérez", devolucion: "2020-01-15" });
    expect(resultado.ok && resultado.equipo.devolucion).toBe("2020-01-15");
  });

  it("sin persona o sin fecha, responde 400 con «Faltan la persona o la fecha de devolución»", async () => {
    const almacen = await conPortatilLibre();
    const falta = { ok: false, status: 400, error: "Faltan la persona o la fecha de devolución" };
    expect(await prestarEquipo(almacen, "portátil 07", { devolucion: "2099-11-20" })).toEqual(falta);
    expect(await prestarEquipo(almacen, "portátil 07", { persona: "  ", devolucion: "2099-11-20" })).toEqual(falta);
    expect(await prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez" })).toEqual(falta);
    expect(await prestarEquipo(almacen, "portátil 07", undefined)).toEqual(falta);
    expect(await listarEquipos(almacen)).toEqual([{ id: "portátil 07", nombre: "Portátil 07", prestado: false }]);
  });

  it("con una fecha que no existe, responde 400 con «La fecha de devolución no es válida»", async () => {
    const almacen = await conPortatilLibre();
    expect(await prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez", devolucion: "2026-02-30" })).toEqual({
      ok: false,
      status: 400,
      error: "La fecha de devolución no es válida",
    });
    expect(await listarEquipos(almacen)).toEqual([{ id: "portátil 07", nombre: "Portátil 07", prestado: false }]);
  });

  it("con el equipo ya prestado, responde 409 con «El equipo ya está prestado» y no cambia el préstamo", async () => {
    const almacen = await conPortatilLibre();
    await prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await prestarEquipo(almacen, "portátil 07", { persona: "Luis Gómez", devolucion: "2099-12-01" })).toEqual({
      ok: false,
      status: 409,
      error: "El equipo ya está prestado",
    });
    expect(await listarEquipos(almacen)).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    ]);
  });

  it("dos préstamos a la vez del mismo equipo: solo pasa uno", async () => {
    const almacen = await conPortatilLibre();
    const resultados = await Promise.all([
      prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" }),
      prestarEquipo(almacen, "portátil 07", { persona: "Luis Gómez", devolucion: "2099-12-01" }),
    ]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
  });

  it("con un equipo que no existe, responde 404 con «No existe el equipo»", async () => {
    expect(await prestarEquipo(almacenEnMemoria(), "no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" })).toEqual({
      ok: false,
      status: 404,
      error: "No existe el equipo",
    });
  });
});

describe("POST /api/equipos/{id}/prestamo", () => {
  let app: FastifyInstance;
  afterEach(async () => {
    await app.close();
  });

  const arrancar = async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Portátil 07" });
    app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutas] });
  };
  const prestar = (id: string, payload: object, cabeceras: Record<string, string> = headers) =>
    app.inject({ method: "POST", url: `/api/equipos/${encodeURIComponent(id)}/prestamo`, headers: cabeceras, payload });

  it("responde 201 con el equipo prestado, que aparece así en GET /api/equipos", async () => {
    await arrancar();
    const respuesta = await prestar("portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    const prestado = { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };
    expect(respuesta.json()).toEqual(prestado);
    expect((await app.inject({ method: "GET", url: "/api/equipos", headers })).json()).toEqual([prestado]);
  });

  it("responde 400 con «La fecha de devolución no es válida» para 2026-02-30", async () => {
    await arrancar();
    const respuesta = await prestar("portátil 07", { persona: "Ana Pérez", devolucion: "2026-02-30" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
  });

  it("responde 400 con «Faltan la persona o la fecha de devolución» sin persona", async () => {
    await arrancar();
    const respuesta = await prestar("portátil 07", { devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
  });

  it("responde 409 con «El equipo ya está prestado» si ya está prestado", async () => {
    await arrancar();
    await prestar("portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await prestar("portátil 07", { persona: "Luis Gómez", devolucion: "2099-12-01" });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo ya está prestado" });
  });

  it("responde 404 con «No existe el equipo» para un id que no existe", async () => {
    await arrancar();
    const respuesta = await prestar("no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("sin token, responde 401 con «Inicia sesión con Google.»", async () => {
    await arrancar();
    const respuesta = await prestar("portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" }, {});
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});

describe("devolverEquipo", () => {
  it("devuelve un equipo prestado, que vuelve a aparecer libre en la lista", async () => {
    const almacen = await conEquipos();
    expect(await devolverEquipo(almacen, "portátil 07")).toEqual({
      ok: true,
      equipo: { id: "portátil 07", nombre: "Portátil 07", prestado: false },
    });
    expect(await listarEquipos(almacen)).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: false },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("después de devolverlo, el equipo se puede prestar otra vez", async () => {
    const almacen = await conEquipos();
    await devolverEquipo(almacen, "portátil 07");
    const resultado = await prestarEquipo(almacen, "portátil 07", { persona: "Luis Gómez", devolucion: "2099-12-01" });
    expect(resultado.ok).toBe(true);
  });

  it("con el equipo libre, responde 409 con «El equipo no está prestado»", async () => {
    expect(await devolverEquipo(await conEquipos(), "proyector sala 2")).toEqual({
      ok: false,
      status: 409,
      error: "El equipo no está prestado",
    });
  });

  it("dos devoluciones a la vez del mismo equipo: solo pasa una", async () => {
    const almacen = await conEquipos();
    const resultados = await Promise.all([devolverEquipo(almacen, "portátil 07"), devolverEquipo(almacen, "portátil 07")]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
  });

  it("con un equipo que no existe, responde 404 con «No existe el equipo»", async () => {
    expect(await devolverEquipo(almacenEnMemoria(), "no-existe")).toEqual({ ok: false, status: 404, error: "No existe el equipo" });
  });
});

describe("POST /api/equipos/{id}/devolucion", () => {
  let app: FastifyInstance;
  afterEach(async () => {
    await app.close();
  });

  const arrancar = async () => {
    app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen: await conEquipos(), contextos: [rutas] });
  };
  const devolver = (id: string, cabeceras: Record<string, string> = headers) =>
    app.inject({ method: "POST", url: `/api/equipos/${encodeURIComponent(id)}/devolucion`, headers: cabeceras });

  it("responde 200 con prestado false, y el equipo aparece libre en GET /api/equipos", async () => {
    await arrancar();
    const respuesta = await devolver("portátil 07");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: "portátil 07", nombre: "Portátil 07", prestado: false });
    expect((await app.inject({ method: "GET", url: "/api/equipos", headers })).json()).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: false },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("responde 409 con «El equipo no está prestado» para un equipo libre", async () => {
    await arrancar();
    const respuesta = await devolver("proyector sala 2");
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo no está prestado" });
  });

  it("responde 404 con «No existe el equipo» para POST /api/equipos/no-existe/devolucion", async () => {
    await arrancar();
    const respuesta = await devolver("no-existe");
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("sin token, responde 401 con «Inicia sesión con Google.» y no devuelve el equipo", async () => {
    await arrancar();
    const respuesta = await devolver("portátil 07", {});
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    const lista = (await app.inject({ method: "GET", url: "/api/equipos", headers })).json<{ prestado: boolean }[]>();
    expect(lista[0]?.prestado).toBe(true);
  });
});

describe("GET /api/equipos", () => {
  let app: FastifyInstance;
  afterEach(async () => {
    await app.close();
  });

  const arrancar = async (almacen: Almacen) => {
    app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutas] });
  };

  it("con sesión, responde 200 con los equipos y su estado", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin token, responde 401 con «Inicia sesión con Google.»", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token que no vale, responde 401 con «Inicia sesión con Google.» y ningún equipo", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: { authorization: "Bearer token-caducado" } });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});
