// HU-API-03: el inventario de IT llama a la API con el token de identidad de su cuenta de servicio. Estos tests usan el
// verificador real (lib/auth.ts) y solo sustituyen la biblioteca de Google, que aquí se porta como ella: rechaza el
// token emitido para otro cliente OAuth y devuelve los datos del token, con «email_verified», al que lo supera.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { rutas as rutasDeEquipos, listarEquipos as listarEquiposDadosDeAlta } from "../equipos/index.js";
import { rutas } from "./index.js";

const google = vi.hoisted(() => {
  interface DatosDelToken {
    aud: string;
    email: string;
    email_verified: boolean;
  }
  const CLIENTE = "cliente-de-la-aplicacion";
  const INVENTARIO = "inventario@proyecto.iam.gserviceaccount.com";
  const tokens: Record<string, DatosDelToken> = {
    "token-del-inventario": { aud: CLIENTE, email: INVENTARIO, email_verified: true },
    "token-de-otro-cliente": { aud: "otro-cliente", email: INVENTARIO, email_verified: true },
    "token-sin-verificar": { aud: CLIENTE, email: INVENTARIO, email_verified: false },
  };
  const verifyIdToken = (opciones: { idToken: string; audience: string }) => {
    const datos = tokens[opciones.idToken];
    if (!datos) return Promise.reject(new Error("Token de Google no válido"));
    if (datos.aud !== opciones.audience) return Promise.reject(new Error("Wrong recipient, payload audience != requiredAudience"));
    return Promise.resolve({ getPayload: () => datos });
  };
  return { CLIENTE, verifyIdToken };
});

vi.mock("google-auth-library", () => ({
  OAuth2Client: class {
    verifyIdToken = google.verifyIdToken;
  },
}));

let almacen: Almacen;
let app: FastifyInstance;

beforeEach(async () => {
  almacen = almacenEnMemoria();
  app = await crearServidor({
    googleClientId: google.CLIENTE,
    verificarToken: verificadorGoogle(google.CLIENTE),
    almacen,
    contextos: [rutasDeEquipos, rutas],
  });
});

afterEach(async () => {
  await app.close();
});

const conToken = (token: string) => ({ authorization: `Bearer ${token}` });

describe("acceso con la cuenta de servicio (HU-API-03)", () => {
  it("con un token de la cuenta de servicio emitido para el cliente de la aplicación, GET /api/equipos responde 200 con la lista", async () => {
    const alta = await app.inject({
      method: "POST",
      url: "/api/equipos",
      headers: conToken("token-del-inventario"),
      payload: { nombre: "Portátil 07" },
    });
    expect(alta.statusCode).toBe(201);
    const respuesta = await app.inject({ url: "/api/equipos", headers: conToken("token-del-inventario") });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id: expect.any(String) as string, nombre: "Portátil 07", prestado: false }]);
  });

  it("sin token, GET /api/equipos responde 401 «Inicia sesión con Google.»", async () => {
    const respuesta = await app.inject({ url: "/api/equipos" });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token de Google emitido para otro cliente OAuth, POST /api/equipos responde 401 y no da de alta el equipo", async () => {
    const respuesta = await app.inject({
      method: "POST",
      url: "/api/equipos",
      headers: conToken("token-de-otro-cliente"),
      payload: { nombre: "Portátil 07" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await listarEquiposDadosDeAlta(almacen)).toEqual([]);
  });

  it("con un token de Google con el correo sin verificar, GET /api/equipos responde 401 «Inicia sesión con Google.»", async () => {
    const respuesta = await app.inject({ url: "/api/equipos", headers: conToken("token-sin-verificar") });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});

describe("el inventario de IT con la API del anexo (HU-API-02)", () => {
  const INVENTARIO = conToken("token-del-inventario");
  const alta = async (nombre: string) =>
    (await app.inject({ method: "POST", url: "/api/equipos", headers: INVENTARIO, payload: { nombre } })).json<{ id: string }>().id;
  const prestar = (id: string) =>
    app.inject({
      method: "POST",
      url: `/api/equipos/${id}/prestamo`,
      headers: INVENTARIO,
      payload: { persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
  const devolver = (id: string) => app.inject({ method: "POST", url: `/api/equipos/${id}/devolucion`, headers: INVENTARIO });
  const lista = async () => (await app.inject({ url: "/api/equipos", headers: INVENTARIO })).json<unknown[]>();

  it("presta «Portátil 07» libre a Ana Pérez hasta el 2099-11-20: 201 con id, nombre, prestado true, persona y devolucion", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await prestar(portatil);
    expect(respuesta.statusCode).toBe(201);
    const esperado = { id: portatil, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };
    expect(respuesta.json()).toEqual(esperado);
    expect(await lista()).toEqual([esperado]);
  });

  it("apunta la devolución de «Portátil 07» prestado a Ana Pérez: 200 con id, nombre y prestado false", async () => {
    const portatil = await alta("Portátil 07");
    await prestar(portatil);
    const respuesta = await devolver(portatil);
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: portatil, nombre: "Portátil 07", prestado: false });
    expect(await lista()).toEqual([{ id: portatil, nombre: "Portátil 07", prestado: false }]);
  });

  it("da de alta «Proyector sala 2»: 201 con id, nombre y prestado false", async () => {
    const respuesta = await app.inject({ method: "POST", url: "/api/equipos", headers: INVENTARIO, payload: { nombre: "Proyector sala 2" } });
    expect(respuesta.statusCode).toBe(201);
    const esperado = { id: expect.any(String) as string, nombre: "Proyector sala 2", prestado: false };
    expect(respuesta.json()).toEqual(esperado);
    expect(await lista()).toEqual([esperado]);
  });

  it("devolver «Portátil 07» libre responde 409 «El equipo no está prestado»", async () => {
    const portatil = await alta("Portátil 07");
    const respuesta = await devolver(portatil);
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({ error: "El equipo no está prestado" });
    expect(await lista()).toEqual([{ id: portatil, nombre: "Portátil 07", prestado: false }]);
  });
});
