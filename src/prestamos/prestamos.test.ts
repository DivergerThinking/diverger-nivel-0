import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo } from "../equipos/index.js";
import { listarEquipos, rutas, type Prestamo } from "./index.js";

const ANA = { email: "ana@example.com", nombre: "Ana" };
const verificarToken = (token: string) => Promise.resolve(token === "token-bueno" ? ANA : null);
const headers = { authorization: "Bearer token-bueno" };

async function conEquipos(): Promise<Almacen> {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Proyector sala 2" });
  await crearEquipo(almacen, { nombre: "Portátil 07" });
  const prestamo: Prestamo = { id: "portátil 07", persona: "Ana Pérez", devolucion: "2099-11-20" };
  await almacen.guardar("prestamos", prestamo.id, prestamo);
  return almacen;
}

describe("listarEquipos", () => {
  it("compone los equipos con su estado: los prestados con persona y devolución, los libres sin ellas", async () => {
    expect(await listarEquipos(await conEquipos())).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin equipos, devuelve una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });
});

describe("GET /api/equipos", () => {
  let app: FastifyInstance;
  afterEach(async () => {
    await app.close();
  });

  const arrancar = async (almacen: Almacen) => {
    app = await crearServidor({ googleClientId: "cliente", verificarToken, almacen, contextos: [rutas] });
  };

  it("con sesión, responde 200 con los equipos y su estado", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin token, responde 401 con «Inicia sesión con Google.»", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token que no vale, responde 401 con «Inicia sesión con Google.» y ningún equipo", async () => {
    await arrancar(await conEquipos());
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: { authorization: "Bearer token-caducado" } });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});
