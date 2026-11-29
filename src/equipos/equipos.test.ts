import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo, listarEquipos, rutas } from "./index.js";

async function conEquipos(almacen: Almacen): Promise<void> {
  await almacen.guardar("equipos_equipos", "e2", { id: "e2", nombre: "Proyector sala 2", prestado: false });
  await almacen.guardar("equipos_equipos", "e1", {
    id: "e1",
    nombre: "Portátil 07",
    prestado: true,
    persona: "Ana Pérez",
    devolucion: "2099-12-15",
  });
}

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});

describe("listarEquipos", () => {
  it("da los equipos con la persona y la devolución de los prestados", async () => {
    const almacen = almacenEnMemoria();
    await conEquipos(almacen);
    expect(await listarEquipos(almacen)).toEqual([
      { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" },
      { id: "e2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin equipos da una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });
});

describe("GET /api/equipos", () => {
  it("con un token válido responde 200 con la lista de equipos", async () => {
    const almacen = almacenEnMemoria();
    await conEquipos(almacen);
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject("/api/equipos");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" },
      { id: "e2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });
});

describe("crearEquipo", () => {
  it("guarda un equipo no prestado con su id y su nombre", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    expect(equipo).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: false });
    expect(equipo.id).not.toBe("");
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it.each([["vacío", ""], ["solo espacios", "   "], ["sin nombre", undefined], ["no es texto", 7]])(
    "con el nombre %s lanza «Falta el nombre del equipo» y no guarda nada",
    async (_caso, nombre) => {
      const almacen = almacenEnMemoria();
      await expect(crearEquipo(almacen, nombre)).rejects.toThrow("Falta el nombre del equipo");
      expect(await listarEquipos(almacen)).toEqual([]);
    },
  );
});

describe("crearEquipo con el nombre repetido", () => {
  it("con otro nombre, aunque empiece igual, da de alta los dos equipos", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, "Portátil 07");
    await crearEquipo(almacen, "Portátil 07 bis");
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Portátil 07", "Portátil 07 bis"]);
  });

  it.each([[" portátil 07 "], ["PORTÁTIL 07"], ["Portátil 07"]])(
    "con el nombre «%s» lanza «Ya hay un equipo con ese nombre» y la lista sigue con un solo equipo",
    async (nombre) => {
      const almacen = almacenEnMemoria();
      const primero = await crearEquipo(almacen, "Portátil 07");
      await expect(crearEquipo(almacen, nombre)).rejects.toThrow("Ya hay un equipo con ese nombre");
      expect(await listarEquipos(almacen)).toEqual([primero]);
    },
  );

  it("dos altas a la vez con el mismo nombre solo crean un equipo", async () => {
    const almacen = almacenEnMemoria();
    const resultados = await Promise.allSettled([crearEquipo(almacen, "Proyector"), crearEquipo(almacen, " proyector")]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });
});

describe("POST /api/equipos con el nombre repetido", () => {
  it("responde 409 «Ya hay un equipo con ese nombre» y no crea ningún equipo", async () => {
    const almacen = almacenEnMemoria();
    const primero = await crearEquipo(almacen, "Portátil 07");
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject({ method: "POST", url: "/api/equipos", payload: { nombre: "PORTÁTIL 07" } });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    expect(await listarEquipos(almacen)).toEqual([primero]);
  });

  it("con otro nombre responde 201 y los dos equipos quedan en la lista", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, "Portátil 07");
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject({ method: "POST", url: "/api/equipos", payload: { nombre: "Portátil 07 bis" } });
    expect(respuesta.statusCode).toBe(201);
    expect(await listarEquipos(almacen)).toHaveLength(2);
  });
});

describe("POST /api/equipos", () => {
  it("responde 201 con el id, el nombre y prestado false, y el equipo queda en la lista", async () => {
    const almacen = almacenEnMemoria();
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject({ method: "POST", url: "/api/equipos", payload: { nombre: "Proyector sala 2" } });
    expect(respuesta.statusCode).toBe(201);
    const equipo = respuesta.json<{ id: string }>();
    expect(equipo).toEqual({ id: equipo.id, nombre: "Proyector sala 2", prestado: false });
    expect(typeof equipo.id).toBe("string");
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it.each([["con el nombre vacío", { nombre: "" }], ["sin nombre", {}]])(
    "%s responde 400 «Falta el nombre del equipo» y no crea ningún equipo",
    async (_caso, payload) => {
      const almacen = almacenEnMemoria();
      app = Fastify();
      await app.register(rutas, { almacen });
      const respuesta = await app.inject({ method: "POST", url: "/api/equipos", payload });
      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
      expect(await listarEquipos(almacen)).toEqual([]);
    },
  );

  it("sin cuerpo responde 400 «Falta el nombre del equipo»", async () => {
    app = Fastify();
    await app.register(rutas, { almacen: almacenEnMemoria() });
    const respuesta = await app.inject({ method: "POST", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
  });
});
