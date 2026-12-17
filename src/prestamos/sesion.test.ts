// HU-ACC-03: GET /api/equipos con el verificador de Google de verdad (lib/auth.ts); solo se simula la librería de Google.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo, rutas as rutasDeEquipos } from "../equipos/index.js";
import { rutas } from "./index.js";

const CLIENTE = "cliente-de-la-aplicacion";
const PORTATIL = "11111111-1111-4111-8111-111111111111";

/** Los tokens de prueba: cada uno dice para qué cliente OAuth lo emitió Google y si el correo está verificado. */
const TOKENS: Record<string, { aud: string; email: string; email_verified: boolean }> = {
  "token-de-it": { aud: CLIENTE, email: "it@example.com", email_verified: true },
  "token-de-otro-cliente": { aud: "otro-cliente", email: "it@example.com", email_verified: true },
  "token-sin-verificar": { aud: CLIENTE, email: "it@example.com", email_verified: false },
};

vi.mock("google-auth-library", () => ({
  // Como la de verdad: rechaza un token que no existe o que se emitió para otra audiencia.
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      const datos = TOKENS[idToken];
      if (!datos) return Promise.reject(new Error("Wrong number of segments in token"));
      if (datos.aud !== audience) return Promise.reject(new Error("Wrong recipient, payload audience != requiredAudience"));
      return Promise.resolve({ getPayload: () => datos });
    }
  },
  GoogleAuth: class {
    getProjectId() {
      return Promise.resolve("mi-proyecto");
    }
  },
}));

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function pedirEquipos(headers: Record<string, string> = {}, url = "/api/equipos") {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Portátil 07" }, () => PORTATIL);
  app = await crearServidor({
    googleClientId: CLIENTE,
    verificarToken: verificadorGoogle(CLIENTE),
    almacen,
    contextos: [rutasDeEquipos, rutas],
  });
  return app.inject({ url, headers });
}

describe("GET /api/equipos exige una sesión válida de Google (HU-ACC-03)", () => {
  it("con el token de «it@example.com», verificado y emitido para el cliente de la aplicación, responde 200 con la lista", async () => {
    const respuesta = await pedirEquipos({ authorization: "Bearer token-de-it" });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin token responde 401 con «Inicia sesión con Google.»", async () => {
    const respuesta = await pedirEquipos();
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("sin token, con la ruta escrita con caracteres codificados, también responde 401 con «Inicia sesión con Google.»", async () => {
    for (const url of ["/%61pi/equipos", "/ap%69/equipos", "/api/%65quipos"]) {
      const respuesta = await pedirEquipos({}, url);
      expect(respuesta.statusCode, url).toBe(401);
      expect(respuesta.json(), url).toEqual({ error: "Inicia sesión con Google." });
      await app?.close();
      app = undefined;
    }
  });

  it("con una cabecera que no es «Bearer <token>» responde 401 con «Inicia sesión con Google.»", async () => {
    const respuesta = await pedirEquipos({ authorization: "token-de-it" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token emitido para otro cliente OAuth responde 401 con «Inicia sesión con Google.»", async () => {
    const respuesta = await pedirEquipos({ authorization: "Bearer token-de-otro-cliente" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token cuyo correo «it@example.com» no está verificado responde 401 con «Inicia sesión con Google.»", async () => {
    const respuesta = await pedirEquipos({ authorization: "Bearer token-sin-verificar" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});
