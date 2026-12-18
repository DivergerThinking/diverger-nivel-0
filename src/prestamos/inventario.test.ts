// HU-ACC-02: el inventario de IT usa la API del anexo con el token de identidad de Google de su cuenta de servicio. Se
// usa el verificador de verdad (lib/auth.ts) y solo se simula la comprobación de Google y el proyecto de GCP.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { cuentasDeLista, verificadorGoogle } from "../../lib/auth.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo } from "../equipos/index.js";
import { prestarEquipo, rutas } from "./index.js";

const CLIENTE = "cliente-de-la-aplicacion";
const INVENTARIO = "inventario@empresa-it.iam.gserviceaccount.com";
const SIN_VERIFICAR = "sin-verificar@example.com";

vi.mock("google-auth-library", () => ({
  // El token de prueba es «<correo>|<cliente OAuth para el que se emitió>». Google rechaza el de otra audiencia.
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      const [email, emitidoPara] = idToken.split("|");
      if (emitidoPara !== audience) return Promise.reject(new Error("Wrong recipient, payload audience != requiredAudience"));
      return Promise.resolve({ getPayload: () => ({ email, email_verified: !email?.startsWith("sin-verificar") }) });
    }
  },
  GoogleAuth: class {
    getProjectId() {
      return Promise.resolve("proyecto-de-la-aplicacion");
    }
  },
}));

let app: FastifyInstance;
afterEach(async () => {
  await app.close();
});

async function arrancar(): Promise<Almacen> {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Portátil 07" });
  await crearEquipo(almacen, { nombre: "Proyector sala 2" });
  await prestarEquipo(almacen, "portátil 07", { persona: "Ana Pérez", devolucion: "2099-11-20" });
  const verificarToken = verificadorGoogle(CLIENTE, { cuentasDeServicio: cuentasDeLista(INVENTARIO) });
  app = await crearServidor({ googleClientId: CLIENTE, verificarToken, almacen, contextos: [rutas] });
  return almacen;
}

const conToken = (email: string, emitidoPara = CLIENTE) => ({ authorization: `Bearer ${email}|${emitidoPara}` });

describe("el inventario de IT con su cuenta de servicio", () => {
  it("con un token verificado y emitido para el cliente OAuth de la aplicación, GET /api/equipos responde 200 con la lista", async () => {
    await arrancar();
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken(INVENTARIO) });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("POST /api/equipos/{id}/devolucion de «Portátil 07» prestado responde 200 con id, nombre y prestado false", async () => {
    await arrancar();
    const respuesta = await app.inject({
      method: "POST",
      url: `/api/equipos/${encodeURIComponent("portátil 07")}/devolucion`,
      headers: conToken(INVENTARIO),
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: "portátil 07", nombre: "Portátil 07", prestado: false });
  });

  it("con un token emitido para otro cliente OAuth, GET /api/equipos responde 401 con «Inicia sesión con Google.»", async () => {
    await arrancar();
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken(INVENTARIO, "otro-cliente") });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("una cuenta con el correo sin verificar y un token para la aplicación recibe 401 con «Inicia sesión con Google.»", async () => {
    await arrancar();
    const respuesta = await app.inject({ method: "GET", url: "/api/equipos", headers: conToken(SIN_VERIFICAR) });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });

  it("con un token rechazado no apunta la devolución: el equipo sigue prestado", async () => {
    await arrancar();
    const url = `/api/equipos/${encodeURIComponent("portátil 07")}/devolucion`;
    const rechazada = await app.inject({ method: "POST", url, headers: conToken(INVENTARIO, "otro-cliente") });
    expect(rechazada.statusCode).toBe(401);
    const lista = (await app.inject({ method: "GET", url: "/api/equipos", headers: conToken(INVENTARIO) })).json<{ prestado: boolean }[]>();
    expect(lista[0]?.prestado).toBe(true);
  });
});
