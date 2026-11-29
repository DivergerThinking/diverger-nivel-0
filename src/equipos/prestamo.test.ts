import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria } from "../../lib/datos.js";
import { crearEquipo, listarEquipos, prestarEquipo, rutas } from "./index.js";

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});

async function servidor(almacen = almacenEnMemoria()) {
  app = Fastify();
  await app.register(rutas, { almacen });
  return { app, almacen };
}

describe("prestarEquipo", () => {
  it("apunta la persona y la devolución y el equipo figura como prestado en la lista", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const prestado = await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    expect(prestado).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" });
    expect(await listarEquipos(almacen)).toEqual([prestado]);
  });

  it.each([
    ["la persona vacía", "", "2099-12-15"],
    ["la persona con solo espacios", "   ", "2099-12-15"],
    ["sin persona", undefined, "2099-12-15"],
    ["sin devolución", "Ana Pérez", undefined],
    ["la devolución vacía", "Ana Pérez", ""],
    ["la persona que no es texto", 7, "2099-12-15"],
  ])("con %s lanza «Faltan la persona o la fecha de devolución» y el equipo sigue sin prestar", async (_caso, persona, devolucion) => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    await expect(prestarEquipo(almacen, equipo.id, persona, devolucion)).rejects.toThrow("Faltan la persona o la fecha de devolución");
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it("con un equipo ya prestado lanza «El equipo ya está prestado» y sigue prestado a la primera persona", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const prestado = await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    await expect(prestarEquipo(almacen, equipo.id, "Luis Gómez", "2099-12-20")).rejects.toThrow("El equipo ya está prestado");
    expect(await listarEquipos(almacen)).toEqual([prestado]);
  });

  it("con un id que no existe lanza «No existe el equipo»", async () => {
    await expect(prestarEquipo(almacenEnMemoria(), "no-existe", "Ana Pérez", "2099-12-15")).rejects.toThrow("No existe el equipo");
  });

  it("dos préstamos a la vez del mismo equipo solo apuntan uno", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const resultados = await Promise.allSettled([
      prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15"),
      prestarEquipo(almacen, equipo.id, "Luis Gómez", "2099-12-16"),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("POST /api/equipos/{id}/prestamo", () => {
  it("responde 201 con el equipo prestado y el préstamo queda en la lista", async () => {
    const { app: servidorApp, almacen } = await servidor();
    const equipo = await crearEquipo(almacen, "Proyector sala 2");
    const respuesta = await servidorApp.inject({
      method: "POST",
      url: `/api/equipos/${equipo.id}/prestamo`,
      payload: { persona: "Ana Pérez", devolucion: "2099-12-15" },
    });
    expect(respuesta.statusCode).toBe(201);
    const esperado = { id: equipo.id, nombre: "Proyector sala 2", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" };
    expect(respuesta.json()).toEqual(esperado);
    expect(await listarEquipos(almacen)).toEqual([esperado]);
  });

  it("sin devolución responde 400 «Faltan la persona o la fecha de devolución» y el equipo sigue sin prestar", async () => {
    const { app: servidorApp, almacen } = await servidor();
    const equipo = await crearEquipo(almacen, "Proyector sala 2");
    const respuesta = await servidorApp.inject({ method: "POST", url: `/api/equipos/${equipo.id}/prestamo`, payload: { persona: "Ana Pérez" } });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
    expect(await listarEquipos(almacen)).toEqual([equipo]);
  });

  it("sin cuerpo responde 400 «Faltan la persona o la fecha de devolución»", async () => {
    const { app: servidorApp, almacen } = await servidor();
    const equipo = await crearEquipo(almacen, "Proyector sala 2");
    const respuesta = await servidorApp.inject({ method: "POST", url: `/api/equipos/${equipo.id}/prestamo` });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Faltan la persona o la fecha de devolución" });
  });

  it("con un id que no existe responde 404 «No existe el equipo»", async () => {
    const { app: servidorApp } = await servidor();
    const respuesta = await servidorApp.inject({
      method: "POST",
      url: "/api/equipos/no-existe/prestamo",
      payload: { persona: "Ana Pérez", devolucion: "2099-12-15" },
    });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: "No existe el equipo" });
  });

  it("con un equipo ya prestado responde 409 «El equipo ya está prestado» y sigue prestado a la primera persona", async () => {
    const { app: servidorApp, almacen } = await servidor();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const prestado = await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2099-12-15");
    const respuesta = await servidorApp.inject({
      method: "POST",
      url: `/api/equipos/${equipo.id}/prestamo`,
      payload: { persona: "Luis Gómez", devolucion: "2099-12-20" },
    });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo ya está prestado" });
    expect(await listarEquipos(almacen)).toEqual([prestado]);
  });
});
