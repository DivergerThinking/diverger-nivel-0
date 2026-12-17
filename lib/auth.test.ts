// Quién puede entrar con un token de Google (harness#1433): solo se simula la comprobación de Google y el proyecto de GCP.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { crearServidor } from "../app/server.js";
import { almacenEnMemoria } from "./datos.js";
import { cuentasDeLista, verificadorGoogle } from "./auth.js";

const google = vi.hoisted(() => ({ proyecto: vi.fn<() => Promise<string>>() }));

vi.mock("google-auth-library", () => ({
  // El token de prueba es el correo de la cuenta. Google da por bueno el de cualquier cuenta de servicio para cualquier
  // audiencia: por eso la audiencia no basta.
  OAuth2Client: class {
    verifyIdToken({ idToken, audience }: { idToken: string; audience: string }) {
      if (audience !== "cliente") return Promise.reject(new Error("Wrong recipient"));
      return Promise.resolve({ getPayload: () => ({ email: idToken, email_verified: idToken !== "sin-verificar@example.com" }) });
    }
  },
  // Como la de verdad: cada cliente pregunta una vez y repite su respuesta, también si fue un fallo.
  GoogleAuth: class {
    private respuesta: Promise<string> | undefined;
    getProjectId() {
      return (this.respuesta ??= google.proyecto());
    }
  },
}));

const PROPIA = "validacion@mi-proyecto.iam.gserviceaccount.com";
const AJENA = "atacante@otro-proyecto.iam.gserviceaccount.com";
const EXTERNA = "inventario@empresa-externa.iam.gserviceaccount.com";

let app: FastifyInstance | undefined;
const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);

beforeEach(() => {
  google.proyecto.mockReset().mockResolvedValue("mi-proyecto");
  aviso.mockClear();
});
afterEach(async () => {
  await app?.close();
  app = undefined;
});

/** El código que recibe la cuenta en una ruta de la plantilla y en una de un contexto. */
async function codigos(email: string, lista?: string): Promise<number[]> {
  app = await crearServidor({ googleClientId: "cliente", almacen: almacenEnMemoria(),
    verificarToken: verificadorGoogle("cliente", { cuentasDeServicio: cuentasDeLista(lista) }) });
  const headers = { authorization: `Bearer ${email}` };
  return [(await app.inject({ url: "/api/yo", headers })).statusCode, (await app.inject({ url: "/api/ejemplo/saludo", headers })).statusCode];
}

describe("quién entra con un token de Google", () => {
  it("una persona entra, sin mirar el proyecto de GCP", async () => {
    expect(await codigos("ana@example.com")).toEqual([200, 200]);
    expect(google.proyecto).not.toHaveBeenCalled();
  });

  it("una persona con el correo sin verificar no entra", async () => {
    expect(await codigos("sin-verificar@example.com")).toEqual([401, 401]);
  });

  it("una cuenta de servicio del proyecto de la aplicación entra", async () => {
    expect(await codigos(PROPIA)).toEqual([200, 200]);
  });

  it("una cuenta de servicio de otro proyecto recibe 401 en todas las rutas, y el registro dice cómo darle acceso", async () => {
    expect(await codigos(AJENA)).toEqual([401, 401]);
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining(AJENA));
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining("cuentas_de_servicio"));
  });

  it("una cuenta de servicio de la lista entra aunque sea de otro proyecto, y las demás no", async () => {
    expect(await codigos(EXTERNA.toUpperCase(), ` otra@x.iam.gserviceaccount.com , ${EXTERNA}`)).toEqual([200, 200]);
    await app?.close();
    expect(await codigos(AJENA, EXTERNA)).toEqual([401, 401]);
  });

  it("no se deja engañar por un proyecto que acaba o empieza como el de la aplicación", async () => {
    for (const email of ["x@no-mi-proyecto.iam.gserviceaccount.com", "x@mi-proyecto.evil.iam.gserviceaccount.com",
      "x@mi-proyecto2.iam.gserviceaccount.com", "123-compute@developer.gserviceaccount.com"]) {
      expect(await codigos(email), email).toEqual([401, 401]);
      await app?.close();
    }
  });

  it("un fallo pasajero al preguntar el proyecto no deja fuera a sus cuentas, y una respuesta buena se recuerda", async () => {
    google.proyecto.mockRejectedValueOnce(new Error("metadata timeout"));
    const verificar = verificadorGoogle("cliente");
    expect(await verificar(PROPIA)).toBeNull();
    expect(await verificar(PROPIA)).toEqual({ email: PROPIA, nombre: PROPIA });
    expect(await verificar(PROPIA)).not.toBeNull();
    expect(google.proyecto).toHaveBeenCalledTimes(2);
  });

  it("si no se sabe el proyecto, solo entran las de la lista", async () => {
    google.proyecto.mockRejectedValue(new Error("Unable to detect a Project Id in the current environment."));
    expect(await codigos(PROPIA)).toEqual([401, 401]);
    await app?.close();
    expect(await codigos(EXTERNA, EXTERNA)).toEqual([200, 200]);
  });
});
