// HU-ACC-03, HU-ACC-04 y HU-ACC-05: el inventario de IT apunta préstamos y devoluciones y consulta los equipos por la API con el token de su cuenta
// de servicio. Pasa por el servidor
// entero, con la verificación de lib/auth.ts, y solo se simula Google: un token vale para el cliente OAuth al que se emitió.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { crearServidor } from "../../app/server.js";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearEquipo } from "../equipos/index.js";
import { listarEquipos, prestarEquipo, rutas } from "./index.js";

const { TOKENS } = vi.hoisted(() => {
  const TOKENS: Partial<Record<string, { aud: string; email: string; email_verified: boolean }>> = {
    "token-inventario": { aud: "cliente-de-la-aplicacion", email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
    // La cuenta de validación es del proyecto de GCP donde corre la aplicación (GOOGLE_CLOUD_PROJECT en los tests).
    "token-validacion": { aud: "cliente-de-la-aplicacion", email: "diverger-validacion@proyecto-app.iam.gserviceaccount.com", email_verified: true },
    // Cualquier cuenta de servicio puede pedir a Google un token con la audiencia de la aplicación.
    "token-ajeno": { aud: "cliente-de-la-aplicacion", email: "atacante@otro-proyecto.iam.gserviceaccount.com", email_verified: true },
    "token-otro-cliente": { aud: "otro-cliente", email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
    "token-sin-verificar": { aud: "cliente-de-la-aplicacion", email: "inventario@example.com", email_verified: false },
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

describe("POST /api/equipos/{id}/prestamo desde el inventario de IT (HU-ACC-03)", () => {
  let app: FastifyInstance;
  let almacen: Almacen;
  let id: string;

  async function arrancar(cuentasInventario: string, proyecto: string) {
    vi.stubEnv("CUENTAS_INVENTARIO", cuentasInventario);
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", proyecto);
    almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  }

  beforeEach(async () => {
    await arrancar("inventario@proyecto.iam.gserviceaccount.com", "proyecto-app");
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const prestar = (equipo: string, cuerpo: unknown, token: string | null = "token-inventario") =>
    app.inject({
      method: "POST",
      url: `/api/equipos/${equipo}/prestamo`,
      payload: JSON.stringify(cuerpo),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });

  const libre = () => ({ id, nombre: "Portátil 07", prestado: false });

  it("con «Portátil 07» libre recibe un 201 con id, nombre, prestado: true, la persona y la fecha de devolución", async () => {
    const respuesta = await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
  });

  it("sin fecha de devolución recibe un 400 con «Faltan la persona o la fecha de devolución» y el equipo sigue libre", async () => {
    const respuesta = await prestar(id, { persona: "Ana Pérez" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([400, { error: "Faltan la persona o la fecha de devolución" }]);
    expect(await listarEquipos(almacen)).toEqual([libre()]);
  });

  it("con la fecha «2026-02-30» recibe un 400 con «La fecha de devolución no es válida» y el equipo sigue libre", async () => {
    const respuesta = await prestar(id, { persona: "Ana Pérez", devolucion: "2026-02-30" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([400, { error: "La fecha de devolución no es válida" }]);
    expect(await listarEquipos(almacen)).toEqual([libre()]);
  });

  it("con «Portátil 07» prestado a «Ana Pérez» recibe un 409 con «El equipo ya está prestado» al prestarlo a «Luis Gil» y sigue prestado a «Ana Pérez»", async () => {
    await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await prestar(id, { persona: "Luis Gil", devolucion: "2099-12-01" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([409, { error: "El equipo ya está prestado" }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });

  it("con el id «no-existe» recibe un 404 con «No existe el equipo»", async () => {
    const respuesta = await prestar("no-existe", { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([404, { error: "No existe el equipo" }]);
  });

  it("sin token recibe un 401 con «Inicia sesión con Google.» y el equipo sigue libre", async () => {
    const respuesta = await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" }, null);
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([libre()]);
  });

  it("con el token de una cuenta de servicio emitido para otro cliente OAuth recibe un 401 y el equipo sigue libre", async () => {
    const respuesta = await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" }, "token-otro-cliente");
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([libre()]);
  });

  it("una cuenta de servicio del proyecto de la aplicación presta y devuelve, sin estar en CUENTAS_INVENTARIO", async () => {
    const prestamo = await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" }, "token-validacion");
    expect(prestamo.statusCode).toBe(201);
    const devolucion = await app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion`, headers: { authorization: "Bearer token-validacion" } });
    expect([devolucion.statusCode, devolucion.json()]).toEqual([200, libre()]);
  });

  it("con el token de la cuenta de servicio de otro proyecto, emitido para la aplicación, no ve, ni presta ni devuelve equipos", async () => {
    const prestamo = await prestar(id, { persona: "Atacante", devolucion: "2099-01-01" }, "token-ajeno");
    expect([prestamo.statusCode, prestamo.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const cabeceras = { authorization: "Bearer token-ajeno" };
    const lista = await app.inject({ method: "GET", url: "/api/equipos", headers: cabeceras });
    expect([lista.statusCode, lista.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(lista.body).not.toContain("Ana Pérez");
    const devolucion = await app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion`, headers: cabeceras });
    expect([devolucion.statusCode, devolucion.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]);
  });

  it("sin CUENTAS_INVENTARIO solo entran las cuentas de servicio del proyecto: la del inventario, de otro, no, y el equipo sigue libre", async () => {
    await app.close();
    await arrancar("", "proyecto-app");
    const respuesta = await prestar(id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([libre()]);
  });
});

describe("POST /api/equipos/{id}/devolucion desde el inventario de IT (HU-ACC-05)", () => {
  let app: FastifyInstance;
  let almacen: Almacen;
  let id: string;

  beforeEach(async () => {
    vi.stubEnv("CUENTAS_INVENTARIO", "inventario@proyecto.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "proyecto-app");
    almacen = almacenEnMemoria();
    ({ id } = await crearEquipo(almacen, "Portátil 07"));
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const devolver = (equipo: string, token: string | null = "token-inventario") =>
    app.inject({ method: "POST", url: `/api/equipos/${equipo}/devolucion`, headers: token ? { authorization: `Bearer ${token}` } : {} });

  const prestadoAAna = () => ({ id, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });

  it("con «Portátil 07» prestado a «Ana Pérez» recibe un 200 con id, nombre y prestado: false, y el equipo se puede volver a prestar", async () => {
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await devolver(id);
    expect([respuesta.statusCode, respuesta.json()]).toEqual([200, { id, nombre: "Portátil 07", prestado: false }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
    await expect(prestarEquipo(almacen, id, { persona: "Luis Gil", devolucion: "2099-12-01" })).resolves.toMatchObject({ prestado: true });
  });

  it("con el id «no-existe» recibe un 404 con «No existe el equipo»", async () => {
    const respuesta = await devolver("no-existe");
    expect([respuesta.statusCode, respuesta.json()]).toEqual([404, { error: "No existe el equipo" }]);
  });

  it("con «Portátil 07» libre recibe un 409 con «El equipo no está prestado»", async () => {
    const respuesta = await devolver(id);
    expect([respuesta.statusCode, respuesta.json()]).toEqual([409, { error: "El equipo no está prestado" }]);
    expect(await listarEquipos(almacen)).toEqual([{ id, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin token recibe un 401 con «Inicia sesión con Google.» y el equipo sigue prestado a «Ana Pérez»", async () => {
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await devolver(id, null);
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([prestadoAAna()]);
  });

  it("con el correo «inventario@example.com» sin verificar recibe un 401 y el equipo sigue prestado a «Ana Pérez»", async () => {
    await prestarEquipo(almacen, id, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await devolver(id, "token-sin-verificar");
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(await listarEquipos(almacen)).toEqual([prestadoAAna()]);
  });
});

describe("GET /api/equipos desde el inventario de IT (HU-ACC-04)", () => {
  let app: FastifyInstance;
  let proyector: string;
  let portatil: string;

  beforeEach(async () => {
    vi.stubEnv("CUENTAS_INVENTARIO", "inventario@proyecto.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "proyecto-app");
    const almacen = almacenEnMemoria();
    ({ id: proyector } = await crearEquipo(almacen, "Proyector sala 2"));
    ({ id: portatil } = await crearEquipo(almacen, "Portátil 07"));
    await prestarEquipo(almacen, portatil, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const googleClientId = "cliente-de-la-aplicacion";
    app = await crearServidor({ googleClientId, verificarToken: verificadorGoogle(googleClientId), almacen, contextos: [rutas] });
  });

  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const consultar = (token: string | null) =>
    app.inject({ method: "GET", url: "/api/equipos", headers: token ? { authorization: `Bearer ${token}` } : {} });

  it("con «Proyector sala 2» libre y «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20 recibe un 200 con los dos equipos", async () => {
    const respuesta = await consultar("token-inventario");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual(
      expect.arrayContaining([
        { id: proyector, nombre: "Proyector sala 2", prestado: false },
        { id: portatil, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      ]),
    );
    expect(respuesta.json()).toHaveLength(2);
  });

  it("sin token recibe un 401 con «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await consultar(null);
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(respuesta.body).not.toContain("Portátil 07");
  });

  it("con el correo «inventario@example.com» sin verificar recibe un 401 con «Inicia sesión con Google.» y ningún equipo", async () => {
    const respuesta = await consultar("token-sin-verificar");
    expect([respuesta.statusCode, respuesta.json()]).toEqual([401, { error: "Inicia sesión con Google." }]);
    expect(respuesta.body).not.toContain("Portátil 07");
  });
});
