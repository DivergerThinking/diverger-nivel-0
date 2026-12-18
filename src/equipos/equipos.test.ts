import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo, listarEquipos, normalizarNombre, obtenerEquipo, rutas } from "./index.js";

const ANA = { email: "ana@example.com", nombre: "Ana" };
const verificarToken = (token: string) => Promise.resolve(token === "token-bueno" ? ANA : null);
const headers = { authorization: "Bearer token-bueno" };

describe("normalizarNombre", () => {
  it("quita los espacios de los extremos y pasa a minúsculas", () => {
    expect(normalizarNombre(" Portátil 07 ")).toBe("portátil 07");
  });
});

describe("crearEquipo", () => {
  it("da de alta un equipo no prestado con el nombre tal como se escribió", async () => {
    const almacen = almacenEnMemoria();
    expect(await crearEquipo(almacen, { nombre: "Portátil 07" })).toEqual({
      ok: true,
      equipo: { id: "portátil 07", nombre: "Portátil 07", prestado: false },
    });
    expect(await listarEquipos(almacen)).toEqual([{ id: "portátil 07", nombre: "Portátil 07" }]);
  });

  it("rechaza un nombre repetido sin distinguir mayúsculas ni espacios en los extremos", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Portátil 07" });
    expect(await crearEquipo(almacen, { nombre: " portátil 07 " })).toEqual({ ok: false, status: 409, error: "Ya hay un equipo con ese nombre" });
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });

  it("de dos altas a la vez con el mismo nombre, solo pasa una", async () => {
    const almacen = almacenEnMemoria();
    const resultados = await Promise.all([crearEquipo(almacen, { nombre: "Portátil 07" }), crearEquipo(almacen, { nombre: "PORTÁTIL 07" })]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    expect(await listarEquipos(almacen)).toHaveLength(1);
  });

  it.each([{ nombre: "" }, { nombre: "   " }, {}, { nombre: 7 }, null, "Portátil 07"])("rechaza el alta sin nombre (%j)", async (cuerpo) => {
    const almacen = almacenEnMemoria();
    expect(await crearEquipo(almacen, cuerpo)).toEqual({ ok: false, status: 400, error: "Falta el nombre del equipo" });
    expect(await listarEquipos(almacen)).toEqual([]);
  });
});

describe("listarEquipos y obtenerEquipo", () => {
  it("lista los equipos por nombre y obtiene uno por su id", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Ratón 02" });
    await crearEquipo(almacen, { nombre: "Monitor 01" });
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Monitor 01", "Ratón 02"]);
    expect(await obtenerEquipo(almacen, "ratón 02")).toEqual({ id: "ratón 02", nombre: "Ratón 02" });
    expect(await obtenerEquipo(almacen, "no existe")).toBeUndefined();
  });

  it("obtiene un equipo dentro de una transacción", async () => {
    const almacen = almacenEnMemoria();
    await crearEquipo(almacen, { nombre: "Portátil 07" });
    expect(await almacen.transaccion((tx) => obtenerEquipo(tx, "portátil 07"))).toEqual({ id: "portátil 07", nombre: "Portátil 07" });
  });
});

describe("POST /api/equipos", () => {
  let app: FastifyInstance;
  let almacen: Almacen;
  afterEach(async () => {
    await app.close();
  });

  const alta = (cuerpo: unknown, cabeceras: Record<string, string> = headers) =>
    app.inject({ method: "POST", url: "/api/equipos", headers: cabeceras, payload: cuerpo as object });

  const arrancar = async () => {
    almacen = almacenEnMemoria();
    app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutas] });
  };

  it("responde 201 con el equipo no prestado", async () => {
    await arrancar();
    const respuesta = await alta({ nombre: "Portátil 07" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: "portátil 07", nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: "portátil 07", nombre: "Portátil 07" }]);
  });

  it("responde 409 con «Ya hay un equipo con ese nombre» si el nombre se repite", async () => {
    await arrancar();
    await alta({ nombre: "Portátil 07" });
    const respuesta = await alta({ nombre: " portátil 07 " });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
  });

  it("responde 400 con «Falta el nombre del equipo» si el nombre está vacío", async () => {
    await arrancar();
    const respuesta = await alta({ nombre: "" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
  });

  it("responde 401 sin sesión", async () => {
    await arrancar();
    const respuesta = await alta({ nombre: "Portátil 07" }, {});
    expect(respuesta.statusCode).toBe(401);
    expect(await listarEquipos(almacen)).toEqual([]);
  });
});
