import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria } from "../../lib/datos.js";
import { crearEquipo, devolverEquipo, listarEquipos, prestarEquipo, rutas } from "./index.js";

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});

async function servidor(almacen = almacenEnMemoria()) {
  app = Fastify();
  await app.register(rutas, { almacen });
  return app;
}

describe("devolverEquipo", () => {
  it("deja el equipo como no prestado, sin persona ni fecha de devolución, también en la lista", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    const devuelto = await devolverEquipo(almacen, equipo.id);
    expect(devuelto).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: equipo.id, nombre: "Portátil 07", prestado: false }]);
  });

  it("un equipo devuelto se puede volver a prestar", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    await devolverEquipo(almacen, equipo.id);
    const prestado = await prestarEquipo(almacen, equipo.id, "Luis Gil", "2099-12-20");
    expect(prestado.persona).toBe("Luis Gil");
  });

  it("con un equipo sin prestar lanza «El equipo no está prestado» y no cambia nada", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Proyector sala 2");
    await expect(devolverEquipo(almacen, equipo.id)).rejects.toThrow("El equipo no está prestado");
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it("con un id que no existe lanza «No existe el equipo»", async () => {
    await expect(devolverEquipo(almacenEnMemoria(), "no-existe")).rejects.toThrow("No existe el equipo");
  });
});

describe("POST /api/equipos/{id}/devolucion", () => {
  it("responde 200 con el equipo y prestado false", async () => {
    const almacen = almacenEnMemoria();
    const servidorApp = await servidor(almacen);
    const equipo = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    const respuesta = await servidorApp.inject({ method: "POST", url: `/api/equipos/${equipo.id}/devolucion` });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: false });
  });

  it("responde 409 con «El equipo no está prestado» y el equipo sigue sin prestar", async () => {
    const almacen = almacenEnMemoria();
    const servidorApp = await servidor(almacen);
    const equipo = await crearEquipo(almacen, "Proyector sala 2");
    const respuesta = await servidorApp.inject({ method: "POST", url: `/api/equipos/${equipo.id}/devolucion` });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo no está prestado" });
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it("responde 404 con «No existe el equipo» si el id no existe", async () => {
    const servidorApp = await servidor();
    const respuesta = await servidorApp.inject({ method: "POST", url: "/api/equipos/no-existe/devolucion" });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });
});
