// HU-ACC-02: el inventario de IT usa la API con el token de su cuenta de servicio, verificado con el verificador de Google
// de verdad (lib/auth.ts); solo se simula la librería de Google.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { verificadorGoogle } from "../../lib/auth.js";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { crearServidor } from "../../app/server.js";
import { crearEquipo, listarEquipos as equiposDeLaOficina, rutas as rutasDeEquipos } from "../equipos/index.js";
import { listarEquipos, prestarEquipo, rutas } from "./index.js";

const CLIENTE = "cliente-de-la-aplicacion";
const PORTATIL = "11111111-1111-4111-8111-111111111111";
const INVENTARIO = "inventario-it@mi-proyecto.iam.gserviceaccount.com";

/** Los tokens de prueba: para qué cliente OAuth los emitió Google, de qué cuenta son y si ya caducaron. */
const TOKENS: Record<string, { aud: string; email: string; email_verified: boolean; caducado?: boolean }> = {
  "token-del-inventario": { aud: CLIENTE, email: INVENTARIO, email_verified: true },
  "token-del-inventario-caducado": { aud: CLIENTE, email: INVENTARIO, email_verified: true, caducado: true },
  "token-de-otro-proyecto": { aud: CLIENTE, email: "intruso@otro-proyecto.iam.gserviceaccount.com", email_verified: true },
};

vi.mock("google-auth-library", () => ({
  // Como la de verdad: rechaza un token que no existe, que caducó o que se emitió para otra audiencia.
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      const datos = TOKENS[idToken];
      if (!datos) return Promise.reject(new Error("Wrong number of segments in token"));
      if (datos.caducado) return Promise.reject(new Error("Token used too late"));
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
  vi.restoreAllMocks();
});

async function servidor(almacen: Almacen): Promise<FastifyInstance> {
  app = await crearServidor({
    googleClientId: CLIENTE,
    verificarToken: verificadorGoogle(CLIENTE),
    almacen,
    contextos: [rutasDeEquipos, rutas],
  });
  return app;
}

async function conPortatil(): Promise<Almacen> {
  const almacen = almacenEnMemoria();
  await crearEquipo(almacen, { nombre: "Portátil 07" }, () => PORTATIL);
  return almacen;
}

const conToken = (token: string) => ({ authorization: `Bearer ${token}` });

describe("el inventario de IT usa la API con su cuenta de servicio (HU-ACC-02)", () => {
  it("criterio 1: con «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20, GET /api/equipos responde 200 con prestado: true, persona y devolucion", async () => {
    const almacen = await conPortatil();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await (await servidor(almacen)).inject({ url: "/api/equipos", headers: conToken("token-del-inventario") });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    ]);
  });

  it("criterio 2: POST /api/equipos/{id}/prestamo de «Portátil 07» responde 201 y la lista de la aplicación lo enseña prestado", async () => {
    const almacen = await conPortatil();
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: `/api/equipos/${PORTATIL}/prestamo`,
      headers: conToken("token-del-inventario"),
      payload: { persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" });
    expect(await listarEquipos(almacen)).toEqual([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
    ]);
  });

  it("criterio 3: POST /api/equipos/{id}/devolucion de «Portátil 07» responde 200 y la lista de la aplicación lo enseña sin prestar", async () => {
    const almacen = await conPortatil();
    await prestarEquipo(almacen, PORTATIL, { persona: "Ana Pérez", devolucion: "2099-11-20" });
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: `/api/equipos/${PORTATIL}/devolucion`,
      headers: conToken("token-del-inventario"),
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ id: PORTATIL, nombre: "Portátil 07", prestado: false });
    expect(await listarEquipos(almacen)).toEqual([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]);
  });

  it("criterio 4: POST /api/equipos con «Proyector sala 2» responde 201 y la lista de la aplicación lo enseña", async () => {
    const almacen = almacenEnMemoria();
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: "/api/equipos",
      headers: conToken("token-del-inventario"),
      payload: { nombre: "Proyector sala 2" },
    });
    expect(respuesta.statusCode).toBe(201);
    const lista = await listarEquipos(almacen);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nombre: "Proyector sala 2", prestado: false });
  });

  it("criterio 5: con un token caducado, POST /api/equipos responde 401 «Inicia sesión con Google.» y «Portátil 08» no se guarda", async () => {
    const almacen = almacenEnMemoria();
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: "/api/equipos",
      headers: conToken("token-del-inventario-caducado"),
      payload: { nombre: "Portátil 08" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await equiposDeLaOficina(almacen)).toEqual([]);
  });

  it("con un token caducado tampoco presta: responde 401 «Inicia sesión con Google.» y «Portátil 07» sigue sin prestar", async () => {
    const almacen = await conPortatil();
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: `/api/equipos/${PORTATIL}/prestamo`,
      headers: conToken("token-del-inventario-caducado"),
      payload: { persona: "Ana Pérez", devolucion: "2099-11-20" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
    expect(await listarEquipos(almacen)).toEqual([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]);
  });

  it("la cuenta de servicio de otro proyecto que no está en la lista recibe 401 «Inicia sesión con Google.» y ningún equipo", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const respuesta = await (await servidor(await conPortatil())).inject({ url: "/api/equipos", headers: conToken("token-de-otro-proyecto") });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual({ error: "Inicia sesión con Google." });
  });
});
