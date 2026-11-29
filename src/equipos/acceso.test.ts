import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

const CLIENTE_DE_LA_APLICACION = "cliente-de-la-aplicacion";

interface Carga {
  audience: string;
  email?: string;
  email_verified?: boolean;
}

// Google firma los tokens; aquí cada texto del token es la carga que Google habría verificado.
const cargas: Record<string, Carga> = {
  "cuenta-de-servicio": { audience: CLIENTE_DE_LA_APLICACION, email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
  "otro-cliente": { audience: "otro-cliente-oauth", email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: true },
  "correo-sin-verificar": { audience: CLIENTE_DE_LA_APLICACION, email: "inventario@proyecto.iam.gserviceaccount.com", email_verified: false },
};

vi.mock("google-auth-library", () => ({
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      const carga = cargas[idToken];
      if (!carga || carga.audience !== audience) return Promise.reject(new Error("Token no válido"));
      return Promise.resolve({ getPayload: () => ({ email: carga.email, email_verified: carga.email_verified }) });
    }
  },
}));

const { verificadorGoogle } = await import("../../lib/auth.js");
const { almacenEnMemoria } = await import("../../lib/datos.js");
const { crearServidor } = await import("../../app/server.js");
const { listarEquipos, rutas } = await import("./index.js");

const ERROR_401 = { error: "Inicia sesión con Google." };

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});

async function servidor(almacen = almacenEnMemoria()): Promise<FastifyInstance> {
  app = await crearServidor({
    googleClientId: CLIENTE_DE_LA_APLICACION,
    verificarToken: verificadorGoogle(CLIENTE_DE_LA_APLICACION),
    almacen,
    contextos: [rutas],
  });
  return app;
}

describe("acceso del inventario de IT a /api/equipos", () => {
  it("con el token de su cuenta de servicio, con el correo verificado y para el cliente de la aplicación, responde 200 con la lista", async () => {
    const almacen = almacenEnMemoria();
    await almacen.guardar("equipos_equipos", "e1", { id: "e1", nombre: "Portátil 07", prestado: false });
    const respuesta = await (await servidor(almacen)).inject({
      method: "GET",
      url: "/api/equipos",
      headers: { authorization: "Bearer cuenta-de-servicio" },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([{ id: "e1", nombre: "Portátil 07", prestado: false }]);
  });

  it("sin token responde 401 «Inicia sesión con Google.»", async () => {
    const respuesta = await (await servidor()).inject("/api/equipos");
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual(ERROR_401);
  });

  it("con un token emitido para otro cliente OAuth responde 401 y no crea ningún equipo", async () => {
    const almacen = almacenEnMemoria();
    const respuesta = await (await servidor(almacen)).inject({
      method: "POST",
      url: "/api/equipos",
      headers: { authorization: "Bearer otro-cliente" },
      payload: { nombre: "Portátil 09" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual(ERROR_401);
    expect(await listarEquipos(almacen)).toEqual([]);
  });

  it("con el correo sin verificar responde 401 «Inicia sesión con Google.»", async () => {
    const respuesta = await (await servidor()).inject({
      method: "GET",
      url: "/api/equipos",
      headers: { authorization: "Bearer correo-sin-verificar" },
    });
    expect(respuesta.statusCode).toBe(401);
    expect(respuesta.json()).toEqual(ERROR_401);
  });
});
