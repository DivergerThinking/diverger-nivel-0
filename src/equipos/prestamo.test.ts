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

  it("acepta una fecha de devolución pasada y la guarda tal como llega", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const prestado = await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2020-11-20");
    expect(prestado.devolucion).toBe("2020-11-20");
    expect(await listarEquipos(almacen)).toEqual([prestado]);
  });

  it("acepta el 29 de febrero de un año bisiesto", async () => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    expect((await prestarEquipo(almacen, equipo.id, "Ana Pérez", "2096-02-29")).devolucion).toBe("2096-02-29");
  });

  it.each([
    ["un día que no existe", "2099-02-30"],
    ["el 29 de febrero de un año que no es bisiesto", "2099-02-29"],
    ["un mes que no existe", "2099-13-01"],
    ["el día cero", "2099-12-00"],
    ["el formato DD/MM/AAAA", "15/12/2099"],
    ["un texto sin forma de fecha", "mañana"],
    ["un día sin ceros", "2099-1-5"],
    ["una fecha con hora", "2099-12-15T10:00:00"],
  ])("con %s lanza «La fecha de devolución no es válida» y el equipo sigue sin prestar", async (_caso, devolucion) => {
    const almacen = almacenEnMemoria();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    await expect(prestarEquipo(almacen, equipo.id, "Ana Pérez", devolucion)).rejects.toThrow("La fecha de devolución no es válida");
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

  it("con una fecha pasada responde 201 y la devuelve como texto AAAA-MM-DD", async () => {
    const { app: servidorApp, almacen } = await servidor();
    const equipo = await crearEquipo(almacen, "Portátil 07");
    const respuesta = await servidorApp.inject({
      method: "POST",
      url: `/api/equipos/${equipo.id}/prestamo`,
      payload: { persona: "Ana Pérez", devolucion: "2020-11-20" },
    });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: equipo.id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2020-11-20" });
  });

  it.each([["2099-02-30"], ["15/12/2099"]])(
    "con la devolución %s responde 400 «La fecha de devolución no es válida» y el equipo sigue sin prestar",
    async (devolucion) => {
      const { app: servidorApp, almacen } = await servidor();
      const equipo = await crearEquipo(almacen, "Portátil 07");
      const respuesta = await servidorApp.inject({
        method: "POST",
        url: `/api/equipos/${equipo.id}/prestamo`,
        payload: { persona: "Ana Pérez", devolucion },
      });
      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toEqual({ error: "La fecha de devolución no es válida" });
      expect(await listarEquipos(almacen)).toEqual([equipo]);
    },
  );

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
