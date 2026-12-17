import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo } from "../equipos/index.js";
import { listarEquipos, rutas } from "./index.js";

/** Apunta el préstamo en curso de un equipo directamente en la colección del contexto. */
async function prestar(almacen: Almacen, equipo: string, persona: string, devolucion: string) {
  await almacen.guardar("prestamos_activos", equipo, { equipo, persona, devolucion });
}

describe("listarEquipos", () => {
  it("sin equipos dados de alta devuelve una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });

  it("con «Portátil 07» y «Proyector sala 2» libres devuelve los dos como libres (HU-EQU-02)", async () => {
    const almacen = almacenEnMemoria();
    const proyector = await crearEquipo(almacen, "Proyector sala 2");
    const portatil = await crearEquipo(almacen, "Portátil 07");
    expect(await listarEquipos(almacen)).toEqual([
      { id: portatil.id, nombre: "Portátil 07", prestado: false },
      { id: proyector.id, nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("devuelve los libres sin persona ni fecha y los prestados con las de su préstamo, ordenados por nombre", async () => {
    const almacen = almacenEnMemoria();
    const proyector = await crearEquipo(almacen, "Proyector sala 2");
    const portatil = await crearEquipo(almacen, "Portátil 07");
    await prestar(almacen, portatil.id, "Ana Pérez", "2099-11-20");
    expect(await listarEquipos(almacen)).toEqual([
      { id: portatil.id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: proyector.id, nombre: "Proyector sala 2", prestado: false },
    ]);
  });
});

describe("GET /api/equipos", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("responde 200 con los equipos y su estado", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin equipos dados de alta responde 200 con una lista vacía (HU-EQU-02)", async () => {
    app = Fastify();
    await app.register(rutas, { almacen: almacenEnMemoria() });
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([]);
  });
});
