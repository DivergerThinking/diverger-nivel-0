import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { listarEquipos, obtenerEquipo, rutas } from "./index.js";

let app: FastifyInstance;
afterEach(async () => {
  await app.close();
});

async function servidor(almacen: Almacen = almacenEnMemoria()): Promise<FastifyInstance> {
  app = Fastify();
  await app.register(rutas, { almacen });
  return app;
}

const alta = (cuerpo: unknown) => app.inject({ method: "POST", url: "/api/equipos", payload: cuerpo as object });

describe("POST /api/equipos (HU-EQU-01)", () => {
  it("da de alta «Portátil 07» como no prestado", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    const respuesta = await alta({ nombre: "Portátil 07" });
    expect(respuesta.statusCode).toBe(201);
    const equipo = respuesta.json<{ id: string; nombre: string; prestado: boolean }>();
    expect(equipo).toEqual({ id: expect.any(String) as string, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: equipo.id, nombre: "Portátil 07" }]);
  });

  it("rechaza el nombre vacío con «Falta el nombre del equipo» y no crea nada", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    for (const cuerpo of [{ nombre: "" }, { nombre: "   " }, {}, { nombre: 7 }]) {
      const respuesta = await alta(cuerpo);
      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
    }
    expect(await listarEquipos(almacen)).toEqual([]);
  });

  it("rechaza « portátil 07 » si ya está «Portátil 07», con «Ya hay un equipo con ese nombre»", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    expect((await alta({ nombre: "Portátil 07" })).statusCode).toBe(201);
    const respuesta = await alta({ nombre: " portátil 07 " });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    const equipos = await listarEquipos(almacen);
    expect(equipos.map((e) => e.nombre)).toEqual(["Portátil 07"]);
  });

  it("dos altas a la vez con el mismo nombre crean un solo equipo", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    const respuestas = await Promise.all([alta({ nombre: "Proyector sala 2" }), alta({ nombre: "PROYECTOR SALA 2" })]);
    expect(respuestas.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });

  it("guarda el nombre sin los espacios del principio y del final", async () => {
    await servidor();
    expect((await alta({ nombre: "  Monitor 3 " })).json<{ nombre: string }>().nombre).toBe("Monitor 3");
  });
});

describe("interfaz para otros contextos", () => {
  it("listarEquipos da todos los equipos con su id y su nombre", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    await alta({ nombre: "Portátil 07" });
    await alta({ nombre: "Proyector sala 2" });
    const nombres = (await listarEquipos(almacen)).map((e) => e.nombre).sort();
    expect(nombres).toEqual(["Portátil 07", "Proyector sala 2"]);
  });

  it("obtenerEquipo da el equipo por su id, o nada si no existe", async () => {
    const almacen = almacenEnMemoria();
    await servidor(almacen);
    const { id } = (await alta({ nombre: "Portátil 07" })).json<{ id: string }>();
    expect(await obtenerEquipo(almacen, id)).toEqual({ id, nombre: "Portátil 07" });
    expect(await obtenerEquipo(almacen, "00000000-0000-4000-8000-000000000000")).toBeUndefined();
    expect(await obtenerEquipo(almacen, "no-existe")).toBeUndefined();
    expect(await obtenerEquipo(almacen, "../equipos_nombres/x")).toBeUndefined();
  });
});
