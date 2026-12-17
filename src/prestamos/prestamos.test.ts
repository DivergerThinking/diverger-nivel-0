import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo } from "../equipos/index.js";
import { devolverEquipo, listarEquipos, prestarEquipo, rutas } from "./index.js";
import { esFechaReal, PrestamoRechazado } from "./prestamos.js";

const IT = { email: "it@example.com", nombre: "IT" };

/** Un servidor con las rutas del contexto y la persona que deja la comprobación de sesión de app/server.ts, o null. */
async function servidorCon(almacen: Almacen, persona: typeof IT | null): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest("persona", null);
  app.addHook("onRequest", (request, _reply, done) => {
    request.persona = persona;
    done();
  });
  await app.register(rutas, { almacen });
  return app;
}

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

describe("esFechaReal", () => {
  it("acepta fechas AAAA-MM-DD que existen, también pasadas o de un 29 de febrero bisiesto", () => {
    for (const fecha of ["2099-11-20", "2020-01-15", "2028-02-29"]) expect(esFechaReal(fecha)).toBe(true);
  });

  it("rechaza las que no existen o no tienen el formato", () => {
    for (const fecha of ["2026-02-30", "2027-02-29", "2099-13-01", "20/11/2099", "2099-1-20", ""]) expect(esFechaReal(fecha)).toBe(false);
  });
});

describe("prestarEquipo (HU-PRE-01)", () => {
  it("presta «Portátil 07» libre a «Ana Pérez» hasta el 2099-11-20 y la lista lo enseña como prestado", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    const prestado = { id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };
    expect(await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" })).toEqual(prestado);
    expect(await listarEquipos(almacen)).toEqual([prestado]);
  });

  it("acepta una fecha pasada y la guarda tal cual", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2020-01-15" });
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2020-01-15" }]);
  });

  it.each([
    ["sin persona", { devolucion: "2099-11-20" }],
    ["con la persona vacía", { persona: "", devolucion: "2099-11-20" }],
    ["con la persona solo de espacios", { persona: "   ", devolucion: "2099-11-20" }],
    ["sin fecha de devolución", { persona: "Ana Pérez" }],
    ["con la fecha vacía", { persona: "Ana Pérez", devolucion: "" }],
    ["con la persona que no es un texto", { persona: 7, devolucion: "2099-11-20" }],
    ["sin cuerpo", undefined],
  ])("%s rechaza con 400 «Faltan la persona o la fecha de devolución» y el equipo sigue libre", async (_caso, cuerpo) => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await expect(prestarEquipo(almacen, id, cuerpo)).rejects.toEqual(new PrestamoRechazado(400, "Faltan la persona o la fecha de devolución"));
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con una fecha que no existe rechaza con 400 «La fecha de devolución no es válida»", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await expect(prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2026-02-30" })).rejects.toEqual(
      new PrestamoRechazado(400, "La fecha de devolución no es válida"),
    );
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con un equipo que no existe rechaza con 404 «No existe el equipo»", async () => {
    await expect(prestarEquipo(almacenEnMemoria(), "no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" })).rejects.toEqual(
      new PrestamoRechazado(404, "No existe el equipo"),
    );
  });

  it("comprueba los datos que faltan antes que el equipo que no existe", async () => {
    await expect(prestarEquipo(almacenEnMemoria(), "no-existe", { persona: "Ana Pérez" })).rejects.toEqual(
      new PrestamoRechazado(400, "Faltan la persona o la fecha de devolución"),
    );
  });

  it("con «Portátil 07» ya prestado a «Ana Pérez» rechaza el préstamo a «Luis Gil» con 409 «El equipo ya está prestado»", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    await expect(prestarEquipo(almacen, id, { persona: "Luis Gil", devolucion: "2099-12-01" })).rejects.toEqual(
      new PrestamoRechazado(409, "El equipo ya está prestado"),
    );
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });

  it("de dos préstamos a la vez del mismo equipo solo pasa uno", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    const resultados = await Promise.allSettled([
      prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" }),
      prestarEquipo(almacen, id, { persona: "Luis Gil", devolucion: "2099-12-01" }),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(resultados.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
});

describe("devolverEquipo (HU-PRE-03)", () => {
  it("con «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20 lo deja libre, sin persona ni fecha de devolución", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await devolverEquipo(almacen, id)).toEqual({ id, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("después de la devolución se puede prestar a otra persona el mismo día", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    await devolverEquipo(almacen, id);
    await prestarEquipo(almacen, id, { persona: "Luis Gil", devolucion: "2099-12-01" });
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Luis Gil", devolucion: "2099-12-01" }]);
  });

  it("con «Portátil 07» ya devuelto rechaza con 409 «El equipo no está prestado» y sigue libre", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    await devolverEquipo(almacen, id);
    await expect(devolverEquipo(almacen, id)).rejects.toEqual(new PrestamoRechazado(409, "El equipo no está prestado"));
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con un equipo que no existe rechaza con 404 «No existe el equipo»", async () => {
    await expect(devolverEquipo(almacenEnMemoria(), "no-existe")).rejects.toEqual(new PrestamoRechazado(404, "No existe el equipo"));
  });

  it("no toca los préstamos de los demás equipos", async () => {
    const almacen = almacenEnMemoria();
    const portatil = await crearEquipo(almacen, "Portátil 07");
    const proyector = await crearEquipo(almacen, "Proyector sala 2");
    await prestarEquipo(almacen, portatil.id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    await prestarEquipo(almacen, proyector.id, { persona: "Luis Gil", devolucion: "2099-12-01" });
    await devolverEquipo(almacen, portatil.id);
    expect(await listarEquipos(almacen)).toEqual([
      { id: portatil.id, nombre: "Portátil 07", prestado: false },
      { id: proyector.id, nombre: "Proyector sala 2", prestado: true, persona: "Luis Gil", devolucion: "2099-12-01" },
    ]);
  });

  it("de dos devoluciones a la vez del mismo equipo solo pasa una", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const resultados = await Promise.allSettled([devolverEquipo(almacen, id), devolverEquipo(almacen, id)]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(resultados.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
});

describe("POST /api/equipos/:id/devolucion", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("responde 200 con el equipo libre", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestar(almacen, id, "Ana Pérez", "2099-11-20");
    app = await servidorCon(almacen, IT);
    const respuesta = await app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion` });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([200, { id, nombre: "Portátil 07", prestado: false }]);
  });

  it("responde 409 «El equipo no está prestado» y 404 «No existe el equipo»", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    app = await servidorCon(almacen, IT);
    const libre = await app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion` });
    expect([libre.statusCode, libre.json()]).toEqual([409, { error: "El equipo no está prestado" }]);
    const noExiste = await app.inject({ method: "POST", url: "/api/equipos/no-existe/devolucion" });
    expect([noExiste.statusCode, noExiste.json()]).toEqual([404, { error: "No existe el equipo" }]);
  });
});

describe("POST /api/equipos/:id/prestamo", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  async function servidor(almacen: Almacen) {
    app = await servidorCon(almacen, IT);
  }

  const prestarPorLaApi = (id: string, cuerpo: object) => app.inject({ method: "POST", url: `/api/equipos/${id}/prestamo`, payload: cuerpo });

  it("responde 201 con el equipo prestado", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await servidor(almacen);
    const respuesta = await prestarPorLaApi(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });

  it("responde 400, 404 y 409 con el mensaje del contrato", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await servidor(almacen);
    const faltan = await prestarPorLaApi(id, { persona: "Ana Pérez" });
    expect([faltan.statusCode, faltan.json()]).toEqual([400, { error: "Faltan la persona o la fecha de devolución" }]);
    const fecha = await prestarPorLaApi(id, { persona: "Ana Pérez", devolucion: "2026-02-30" });
    expect([fecha.statusCode, fecha.json()]).toEqual([400, { error: "La fecha de devolución no es válida" }]);
    const noExiste = await prestarPorLaApi("no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect([noExiste.statusCode, noExiste.json()]).toEqual([404, { error: "No existe el equipo" }]);
    await prestarPorLaApi(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const prestado = await prestarPorLaApi(id, { persona: "Luis Gil", devolucion: "2099-12-01" });
    expect([prestado.statusCode, prestado.json()]).toEqual([409, { error: "El equipo ya está prestado" }]);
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
    app = await servidorCon(almacen, IT);
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin equipos dados de alta responde 200 con una lista vacía (HU-EQU-02)", async () => {
    app = await servidorCon(almacenEnMemoria(), IT);
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([]);
  });
});

describe("rutas sin la persona de la sesión", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("no enseñan los equipos ni apuntan el préstamo aunque nadie haya comprobado la sesión antes, y el equipo sigue libre", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    app = await servidorCon(almacen, null);
    const lista = await app.inject({ method: "GET", url: "/api/equipos" });
    expect([lista.statusCode, lista.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    const prestamo = await app.inject({ method: "POST", url: `/api/equipos/${id}/prestamo`, payload: { persona: "Luis Gil", devolucion: "2099-11-20" } });
    expect([prestamo.statusCode, prestamo.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("no apuntan la devolución y el equipo sigue prestado", async () => {
    const almacen = almacenEnMemoria();
    const { id } = await crearEquipo(almacen, "Portátil 07");
    await prestar(almacen, id, "Ana Pérez", "2099-11-20");
    app = await servidorCon(almacen, null);
    const devolucion = await app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion` });
    expect([devolucion.statusCode, devolucion.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });
});
