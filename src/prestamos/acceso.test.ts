// HU-ACC-01: la pantalla de equipos pide GET /api/equipos con el token de Google de la sesión. Pasa por el servidor entero,
// con la verificación de lib/auth.ts, y solo se simula Google.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { crearServidor } from "../../app/server.js";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria } from "../../lib/datos.js";
import { crearEquipo } from "../equipos/index.js";
import { rutas } from "./index.js";

const { TOKENS } = vi.hoisted(() => {
  const TOKENS: Partial<Record<string, { aud: string; email: string; email_verified: boolean; name?: string }>> = {
    "token-it": { aud: "cliente-de-la-aplicacion", email: "it@example.com", email_verified: true, name: "IT" },
    "token-sin-verificar": { aud: "cliente-de-la-aplicacion", email: "it@example.com", email_verified: false },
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

describe("entrar con la cuenta de Google (HU-ACC-01)", () => {
  let app: FastifyInstance;
  let id: string;

  beforeEach(async () => {
    const almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
  });

  const pedir = (url: string, token?: string) =>
    app.inject({ method: "GET", url, headers: token ? { authorization: `Bearer ${token}` } : {} });

  it("con la cuenta «it@example.com» y el correo verificado, la sesión es suya y ve los equipos", async () => {
    expect((await pedir("/api/yo", "token-it")).json()).toEqual({ email: "it@example.com", nombre: "IT" });
    const respuesta = await pedir("/api/equipos", "token-it");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin sesión recibe «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await pedir("/api/equipos");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con el correo sin verificar recibe «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await pedir("/api/equipos", "token-sin-verificar");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});
