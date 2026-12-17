// HU-ACC-02: el inventario de IT da de alta equipos por la API con el token de su cuenta de servicio. Pasa por el servidor
// entero, con la verificación de lib/auth.ts, y solo se simula Google: un token vale para el cliente OAuth al que se emitió.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { crearServidor } from "../../app/server.js";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { listarEquipos, rutas } from "./index.js";

const { TOKENS } = vi.hoisted(() => {
  const TOKENS: Partial<Record<string, { aud: string; email: string; email_verified: boolean }>> = {
    "token-inventario": { aud: "cliente-de-la-aplicacion", email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
    "token-otra-aplicacion": { aud: "cliente-de-otra-aplicacion", email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
  };
  return { TOKENS };
});

vi.mock("google-auth-library", () => ({
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      const datos = TOKENS[idToken];
      if (!datos || datos.aud !== audience) return Promise.reject(new Error("Wrong recipient, payload audience != requiredAudience"));
      return Promise.resolve({ getPayload: () => datos });
    }
  },
}));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("POST /api/equipos desde el inventario de IT (HU-ACC-02)", () => {
  let app: FastifyInstance;
  let almacen: Almacen;

  beforeEach(async () => {
    almacen = almacenEnMemoria();
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
  });

  const alta = (token: string, cuerpo: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/equipos",
      payload: JSON.stringify(cuerpo),
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    });

  it("con el token de su cuenta de servicio recibe un 201 con el id, el nombre y prestado: false", async () => {
    const respuesta = await alta("token-inventario", { nombre: "Portátil 07" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: expect.stringMatching(UUID) as unknown, nombre: "Portátil 07", prestado: false });
  });

  it("con el nombre vacío recibe un 400 con «Falta el nombre del equipo» y no se guarda ningún equipo", async () => {
    const respuesta = await alta("token-inventario", { nombre: "" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: "Falta el nombre del equipo" });
    expect(await listarEquipos(almacen)).toEqual([]);
  });

  it("con « portátil 07 » ya dado de alta recibe un 409 con «Ya hay un equipo con ese nombre» y sigue habiendo un solo «Portátil 07»", async () => {
    await alta("token-inventario", { nombre: "Portátil 07" });
    const respuesta = await alta("token-inventario", { nombre: " portátil 07 " });
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "Ya hay un equipo con ese nombre" });
    expect((await listarEquipos(almacen)).map((e) => e.nombre)).toEqual(["Portátil 07"]);
  });

  it("con un token emitido para el cliente OAuth de otra aplicación recibe un 401 con «Inicia sesión con Google.» y «Portátil 08» no se guarda", async () => {
    const respuesta = await alta("token-otra-aplicacion", { nombre: "Portátil 08" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await listarEquipos(almacen)).toEqual([]);
  });
});
