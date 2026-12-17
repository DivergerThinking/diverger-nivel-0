// HU-ACC-01: la pantalla de equipos pide GET /api/equipos con el token de Google de la sesión. Pasa por el servidor entero,
// con la verificación de lib/auth.ts, y solo se simula Google.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { crearServidor } from "../../app/server.js";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria } from "../../lib/datos.js";
import { crearEquipo } from "../equipos/index.js";
import { prestarEquipo, rutas } from "./index.js";

const { TOKENS } = vi.hoisted(() => {
  const TOKENS: Partial<Record<string, { aud: string; email: string; email_verified: boolean; name?: string }>> = {
    "token-it": { aud: "cliente-de-la-aplicacion", email: "it@example.com", email_verified: true, name: "IT" },
    "token-sin-verificar": { aud: "cliente-de-la-aplicacion", email: "it@example.com", email_verified: false },
    "token-validacion": { aud: "cliente-de-la-aplicacion", email: "diverger-validacion@proyecto-app.iam.gserviceaccount.com", email_verified: true },
    "token-ajeno": { aud: "cliente-de-la-aplicacion", email: "atacante@otro-proyecto.iam.gserviceaccount.com", email_verified: true },
    // La cuenta de validación del recorrido de staging, del proyecto donde corre staging (infra/staging.tfvars).
    "token-validacion-staging": { aud: "cliente-de-la-aplicacion", email: "diverger-validacion@diverger-exp-harness.iam.gserviceaccount.com", email_verified: true },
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
    // El proyecto de GCP donde corre la aplicación, el de la cuenta de validación del recorrido de staging.
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "proyecto-app");
    const almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const pedir = (url: string, token?: string) =>
    app.inject({ method: "GET", url, headers: token ? { authorization: `Bearer ${token}` } : {} });

  it("con la cuenta «it@example.com» y el correo verificado, la sesión es suya y ve los equipos", async () => {
    expect((await pedir("/api/yo", "token-it")).json()).toEqual({ email: "it@example.com", nombre: "IT" });
    const respuesta = await pedir("/api/equipos", "token-it");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con la sesión de la cuenta de servicio de validación, del proyecto de la aplicación, también ve los equipos", async () => {
    const respuesta = await pedir("/api/equipos", "token-validacion");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con el token de una cuenta de servicio de otro proyecto recibe «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await pedir("/api/equipos", "token-ajeno");
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(respuesta.body).not.toContain("Portátil 07");
  });

  it("sin sesión recibe «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await pedir("/api/equipos");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("sin sesión no puede prestar un equipo, recibe «Inicia sesión con Google.» y el equipo sigue libre", async () => {
    const respuesta = await app.inject({ method: "POST", url: `/api/equipos/${id}/prestamo`, payload: { persona: "Ana Pérez", devolucion: "2099-11-20" } });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect((await pedir("/api/equipos", "token-it")).json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin sesión y con la ruta escrita «/%61pi/…» no ve los equipos ni puede prestarlos, y el equipo sigue libre", async () => {
    const lista = await pedir("/%61pi/equipos");
    expect([lista.statusCode, lista.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    const prestamo = await app.inject({ method: "POST", url: `/%61pi/equipos/${id}/prestamo`, payload: { persona: "Luis Gil", devolucion: "2099-11-20" } });
    expect([prestamo.statusCode, prestamo.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect((await pedir("/api/equipos", "token-it")).json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("con el correo sin verificar recibe «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await pedir("/api/equipos", "token-sin-verificar");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});

describe("ver la lista de equipos en staging (HU-EQU-02, P-06)", () => {
  let app: FastifyInstance;
  let portatil: string;
  let proyector: string;

  beforeEach(async () => {
    // Como en Cloud Run: sin CUENTAS_INVENTARIO ni GOOGLE_CLOUD_PROJECT, el proyecto sale del servidor de metadatos.
    vi.stubEnv("CUENTAS_INVENTARIO", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("diverger-exp-harness"))));
    const almacen = almacenEnMemoria();
    ({ id: portatil } = await crearEquipo(almacen, "Portátil 07"));
    ({ id: proyector } = await crearEquipo(almacen, "Proyector sala 2"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("con «Portátil 07» y «Proyector sala 2» libres, la persona de IT y la cuenta de validación ven los dos como libres", async () => {
    for (const token of ["token-it", "token-validacion-staging"]) {
      const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: { authorization: `Bearer ${token}` } });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual(
        expect.arrayContaining([
          { id: portatil, nombre: "Portátil 07", prestado: false },
          { id: proyector, nombre: "Proyector sala 2", prestado: false },
        ]),
      );
      expect(respuesta.json()).toHaveLength(2);
    }
  });

  it("la cuenta de servicio de otro proyecto recibe «Inicia sesión con Google.» y ni «Portátil 07» ni «Proyector sala 2»", async () => {
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: { authorization: "Bearer token-ajeno" } });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(respuesta.body).not.toContain("Portátil 07");
    expect(respuesta.body).not.toContain("Proyector sala 2");
  });
});

describe("apuntar un préstamo en staging (HU-PRE-01, P-08)", () => {
  let app: FastifyInstance;
  let id: string;

  beforeEach(async () => {
    // Como en Cloud Run: sin CUENTAS_INVENTARIO ni GOOGLE_CLOUD_PROJECT, el proyecto sale del servidor de metadatos.
    vi.stubEnv("CUENTAS_INVENTARIO", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("diverger-exp-harness"))));
    const almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const conToken = (token: string) => ({ authorization: `Bearer ${token}` });

  it("la cuenta de validación ve «Portátil 07» libre, lo presta a «Ana Pérez» hasta el 2099-11-20 y lo ve como prestado", async () => {
    const antes = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken("token-validacion-staging") });
    expect([antes.statusCode, antes.json()]).toEqual([200, [{ id, nombre: "Portátil 07", prestado: false }]]);
    const prestamo = await app.inject({
      method: "POST",
      url: `/api/equipos/${id}/prestamo`,
      headers: conToken("token-validacion-staging"),
      payload: { persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
    expect(prestamo.statusCode).toBe(201);
    const despues = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken("token-validacion-staging") });
    expect(despues.json()).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });

  it("la cuenta de servicio de otro proyecto no puede prestar: recibe «Inicia sesión con Google.» y el equipo sigue libre", async () => {
    const prestamo = await app.inject({
      method: "POST",
      url: `/api/equipos/${id}/prestamo`,
      headers: conToken("token-ajeno"),
      payload: { persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
    expect([prestamo.statusCode, prestamo.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    const lista = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken("token-it") });
    expect(lista.json()).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });
});

describe("ver los equipos prestados (HU-PRE-02)", () => {
  let app: FastifyInstance;
  let id: string;

  beforeEach(async () => {
    const almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
  });

  it("con sesión ve «Portátil 07» como prestado, con «Ana Pérez» y su fecha de devolución", async () => {
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: { authorization: "Bearer token-it" } });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });

  it("sin sesión recibe «Inicia sesión con Google.» y ni «Portátil 07» ni «Ana Pérez»", async () => {
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(respuesta.body).not.toContain("Portátil 07");
    expect(respuesta.body).not.toContain("Ana Pérez");
  });
});
