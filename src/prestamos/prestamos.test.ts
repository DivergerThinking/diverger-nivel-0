import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo, rutas as rutasDeEquipos } from "../equipos/index.js";
import { listarEquipos, rutas } from "./index.js";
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
