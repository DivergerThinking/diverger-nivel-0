import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo, listarEquipos, obtenerEquipo, rutas } from "./index.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("crearEquipo", () => {
  it("da de alta el equipo libre, con un UUID y el nombre sin espacios al principio ni al final", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, " Portátil 07 ");
    expect(equipo).toEqual({ id: expect.stringMatching(UUID) as unknown, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: equipo.id, nombre: "Portátil 07" }]);
  });

  it.each([[""], ["   "], [undefined], [7]])("rechaza el nombre %j con «Falta el nombre del equipo» y no guarda nada", async (nombre) => {
    const almacen = almacenEnMemoria();
    await expect(crearEquipo(almacen, nombre)).rejects.toMatchObject({ status: 400, message: "Falta el nombre del equipo" });
    expect(await listarEquipos(almacen)).toEqual([]);
    expect(await almacen.listar("equipos_nombres")).toEqual([]);
  });

  it("rechaza un nombre repetido sin distinguir mayúsculas ni espacios y deja un solo equipo", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, "Portátil 07");
    await expect(crearEquipo(almacen, " portátil 07 ")).rejects.toMatchObject({ status: 409, message: "Ya hay un equipo con ese nombre" });
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Portátil 07"]);
  });

  it("de dos altas a la vez con el mismo nombre solo pasa una", async () => {
    const almacen = almacenEnMemoria();
    const resultados = await Promise.allSettled([crearEquipo(almacen, "Portátil 07"), crearEquipo(almacen, "PORTÁTIL 07")]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });
});

describe("obtenerEquipo", () => {
  it("devuelve el equipo por su id", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Proyector sala 2");
    expect(await obtenerEquipo(almacen, id)).toEqual({ id, nombre: "Proyector sala 2" });
  });

  it("no encuentra un id que no es de ningún equipo", async () => {
    const almacen = almacenEnMemoria();
    expect(await obtenerEquipo(almacen, "6f1c2a4e-9b7d-4c3a-8e2f-1a2b3c4d5e6f")).toBeUndefined();
  });

  it("no consulta la base con un id sin forma de UUID", async () => {
    const almacen = almacenEnMemoria();
    let consultas = 0;
    const espia: Almacen = {
      ...almacen,
      obtener: <T extends object>(coleccion: string, id: string) => {
        consultas++;
        return almacen.obtener<T>(coleccion, id);
      },
    };
    expect(await obtenerEquipo(espia, "no-existe")).toBeUndefined();
    expect(consultas).toBe(0);
  });
});

describe("POST /api/equipos", () => {
  let app: FastifyInstance;
  let almacen: Almacen;

  async function arrancar() {
    almacen = almacenEnMemoria();
    app = Fastify();
    await app.register(rutas, { almacen });
  }

  const alta = (cuerpo: unknown) => app.inject({ method: "POST", url: "/api/equipos", payload: JSON.stringify(cuerpo), headers: { "content-type": "application/json" } });

  afterEach(async () => {
    await app.close();
  });

  it("responde 201 con el id, el nombre y prestado: false", async () => {
    await arrancar();
    const respuesta = await alta({ nombre: "Portátil 07" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: expect.stringMatching(UUID) as unknown, nombre: "Portátil 07", prestado: false });
  });

  it("responde 400 con «Falta el nombre del equipo» si el nombre está vacío o falta", async () => {
    await arrancar();
    for (const cuerpo of [{ nombre: "" }, {}]) {
      const respuesta = await alta(cuerpo);
      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
    }
    expect(await listarEquipos(almacen)).toEqual([]);
  });

  it("responde 409 con «Ya hay un equipo con ese nombre» y sigue habiendo un solo «Portátil 07»", async () => {
    await arrancar();
    await alta({ nombre: "Portátil 07" });
    const respuesta = await alta({ nombre: " portátil 07 " });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Portátil 07"]);
  });
});
