import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo, listarEquipos, obtenerEquipo, rutas } from "./index.js";
import { EQUIPOS, NOMBRES, claveDeNombre } from "./equipos.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function servidor(almacen: Almacen): Promise<FastifyInstance> {
  app = Fastify();
  await app.register(rutas, { almacen });
  return app;
}

function alta(instancia: FastifyInstance, payload?: string) {
  return instancia.inject({
    method: "POST",
    url: "/api/equipos",
    ...(payload !== undefined ? { payload, headers: { "content-type": "application/json" } } : {}),
  });
}

describe("POST /api/equipos", () => {
  it("da de alta «Portátil 07» con 201, un id, su nombre y prestado: false", async () => {
    const almacen = almacenEnMemoria();
    const respuesta = await alta(await servidor(almacen), JSON.stringify({ nombre: "Portátil 07" }));
    expect(respuesta.statusCode).toBe(201);
    const equipo = respuesta.json<{ id: string; nombre: string; prestado: boolean }>();
    expect(equipo.id).toMatch(UUID);
    expect(equipo).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: false });
    expect(await almacen.listar(EQUIPOS)).toEqual([{ id: equipo.id, nombre: "Portátil 07" }]);
    expect(await almacen.obtener(NOMBRES, claveDeNombre("portátil 07"))).toEqual({ equipo: equipo.id });
  });

  it("guarda el nombre sin espacios al principio ni al final", async () => {
    const respuesta = await alta(await servidor(almacenEnMemoria()), JSON.stringify({ nombre: "  Portátil 07 " }));
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json<{ nombre: string }>().nombre).toBe("Portátil 07");
  });

  it.each([
    ["el nombre vacío", JSON.stringify({ nombre: "" })],
    ["el cuerpo sin nombre", JSON.stringify({})],
    ["un nombre solo con espacios", JSON.stringify({ nombre: "   " })],
    ["un nombre que no es un texto", JSON.stringify({ nombre: 7 })],
    ["un cuerpo que no es un objeto", JSON.stringify("Portátil 07")],
    ["un cuerpo vacío", ""],
    ["un cuerpo que no es JSON", "{nombre"],
  ])("con %s responde 400 «Falta el nombre del equipo» y no guarda nada", async (_caso, payload) => {
    const almacen = almacenEnMemoria();
    const respuesta = await alta(await servidor(almacen), payload);
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
    expect(await almacen.listar(EQUIPOS)).toEqual([]);
    expect(await almacen.listar(NOMBRES)).toEqual([]);
  });

  it("sin cuerpo responde 400 «Falta el nombre del equipo»", async () => {
    const respuesta = await alta(await servidor(almacenEnMemoria()));
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
  });

  it("con « portátil 07 » ya dado de alta «Portátil 07» responde 409 y sigue habiendo uno solo", async () => {
    const almacen = almacenEnMemoria();
    const instancia = await servidor(almacen);
    expect((await alta(instancia, JSON.stringify({ nombre: "Portátil 07" }))).statusCode).toBe(201);
    const respuesta = await alta(instancia, JSON.stringify({ nombre: " portátil 07 " }));
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    expect(await almacen.listar(EQUIPOS)).toHaveLength(1);
  });
});

describe("crearEquipo", () => {
  it("dos altas a la vez con el mismo nombre guardan un solo equipo", async () => {
    const almacen = almacenEnMemoria();
    const resultados = await Promise.all([
      crearEquipo(almacen, { nombre: "Portátil 07" }),
      crearEquipo(almacen, { nombre: "PORTÁTIL 07" }),
    ]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(resultados.filter((r) => !r.ok)).toEqual([{ ok: false, status: 409, error: "Ya hay un equipo con ese nombre" }]);
    expect(await almacen.listar(EQUIPOS)).toHaveLength(1);
  });
});

describe("listarEquipos y obtenerEquipo", () => {
  it("listarEquipos da todos los equipos con su id y su nombre, ordenados por nombre", async () => {
    const almacen = almacenEnMemoria();
    const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
    await crearEquipo(almacen, { nombre: "Ratón 02" }, () => ids[0] ?? "");
    await crearEquipo(almacen, { nombre: "Portátil 07" }, () => ids[1] ?? "");
    expect(await listarEquipos(almacen)).toEqual([
      { id: ids[1], nombre: "Portátil 07" },
      { id: ids[0], nombre: "Ratón 02" },
    ]);
  });

  it("listarEquipos sin equipos da una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });

  it("obtenerEquipo da el equipo por su id", async () => {
    const almacen = almacenEnMemoria();
    const resultado = await crearEquipo(almacen, { nombre: "Portátil 07" });
    if (!resultado.ok) throw new Error("El alta debía funcionar");
    expect(await obtenerEquipo(almacen, resultado.equipo.id)).toEqual({ id: resultado.equipo.id, nombre: "Portátil 07" });
  });

  it("obtenerEquipo da undefined con un id que no es de ningún equipo", async () => {
    expect(await obtenerEquipo(almacenEnMemoria(), "33333333-3333-4333-8333-333333333333")).toBeUndefined();
  });

  it("obtenerEquipo no consulta la base con un id sin forma de UUID", async () => {
    const almacen = almacenEnMemoria();
    let consultas = 0;
    const espia: Almacen = {
      ...almacen,
      obtener: <T extends object>(coleccion: string, id: string) => {
        consultas += 1;
        return almacen.obtener<T>(coleccion, id);
      },
    };
    expect(await obtenerEquipo(espia, "../otra-coleccion")).toBeUndefined();
    expect(consultas).toBe(0);
  });
});
