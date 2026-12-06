import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { listarEquipos, normalizarNombre, obtenerEquipo, rutas } from "./index.js";

let almacen: Almacen;
let app: FastifyInstance;

beforeEach(async () => {
  almacen = almacenEnMemoria();
  app = Fastify();
  await app.register(rutas, { almacen });
});

afterEach(async () => {
  await app.close();
});

const alta = (cuerpo: unknown) => app.inject({ method: "POST", url: "/api/equipos", payload: cuerpo as object });

describe("normalizarNombre", () => {
  it("ignora mayúsculas y espacios al principio y al final", () => {
    expect(normalizarNombre(" portátil 07 ")).toBe(normalizarNombre("Portátil 07"));
  });
});

describe("POST /api/equipos (HU-EQU-01)", () => {
  it("da de alta «Portátil 07»: 201 con su nombre y no prestado, y aparece en la lista", async () => {
    const respuesta = await alta({ nombre: "Portátil 07" });
    expect(respuesta.statusCode).toBe(201);
    const equipo = respuesta.json<{ id: string; nombre: string; prestado: boolean }>();
    expect(equipo).toEqual({ id: expect.any(String) as string, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: equipo.id, nombre: "Portátil 07", nombreNormalizado: "portátil 07" }]);
    expect(await obtenerEquipo(almacen, equipo.id)).toMatchObject({ nombre: "Portátil 07" });
  });

  it.each([{ nombre: "" }, { nombre: "   " }, {}, { nombre: 7 }])("con el nombre vacío (%j) responde 400 y no crea nada", async (cuerpo) => {
    const respuesta = await alta(cuerpo);
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
    expect(await listarEquipos(almacen)).toEqual([]);
  });

  it("con « portátil 07 » tras «Portátil 07» responde 409 y la lista sigue con un solo equipo", async () => {
    expect((await alta({ nombre: "Portátil 07" })).statusCode).toBe(201);
    const respuesta = await alta({ nombre: " portátil 07 " });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Portátil 07"]);
  });

  it("dos altas a la vez con el mismo nombre crean un solo equipo", async () => {
    const respuestas = await Promise.all([alta({ nombre: "Proyector sala 2" }), alta({ nombre: "PROYECTOR SALA 2" })]);
    expect(respuestas.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });

  it("obtenerEquipo devuelve undefined si el equipo no existe", async () => {
    expect(await obtenerEquipo(almacen, "no-existe")).toBeUndefined();
  });
});

describe("POST /api/equipos para el inventario de IT (HU-API-02)", () => {
  it("sin ningún «Proyector sala 2», responde 201 con id, nombre «Proyector sala 2» y prestado false, sin más campos", async () => {
    const respuesta = await alta({ nombre: "Proyector sala 2" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.headers["content-type"]).toMatch(/^application\/json/);
    const equipo = respuesta.json<Record<string, unknown>>();
    expect(Object.keys(equipo).sort()).toEqual(["id", "nombre", "prestado"]);
    expect(equipo).toEqual({ id: expect.any(String) as string, nombre: "Proyector sala 2", prestado: false });
    expect(equipo.id).not.toBe("");
    expect(await obtenerEquipo(almacen, equipo.id as string)).toMatchObject({ nombre: "Proyector sala 2" });
  });

  it("cada alta recibe un id distinto con el que el equipo aparece en la lista", async () => {
    const primero = (await alta({ nombre: "Portátil 07" })).json<{ id: string }>();
    const segundo = (await alta({ nombre: "Proyector sala 2" })).json<{ id: string }>();
    expect(primero.id).not.toBe(segundo.id);
    expect((await listarEquipos(almacen)).map((e) => e.id).sort()).toEqual([primero.id, segundo.id].sort());
  });
});
