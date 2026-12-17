import { afterEach, describe, expect, it, vi } from "vitest";
import { cuentaAutorizada, cuentasDeLista, esCuentaDeServicio, esDelProyecto, proyectoDeGcp } from "./cuentas.js";

const INVENTARIO = "inventario@proyecto.iam.gserviceaccount.com";

describe("esCuentaDeServicio", () => {
  it("reconoce las cuentas de servicio de Google", () => {
    for (const email of [INVENTARIO, "123-compute@developer.gserviceaccount.com", "proyecto@appspot.gserviceaccount.com", "X@P.IAM.GSERVICEACCOUNT.COM"]) {
      expect(esCuentaDeServicio(email)).toBe(true);
    }
  });

  it("no confunde con ellas el correo de una persona", () => {
    for (const email of ["it@example.com", "ana@gserviceaccount.com.example.com", "gserviceaccount.com@example.com"]) {
      expect(esCuentaDeServicio(email)).toBe(false);
    }
  });
});

describe("cuentasDeLista", () => {
  it("separa por comas, quita espacios y vacíos y pasa a minúsculas", () => {
    expect(cuentasDeLista(` ${INVENTARIO.toUpperCase()} , ,otra@p.iam.gserviceaccount.com`)).toEqual(
      new Set([INVENTARIO, "otra@p.iam.gserviceaccount.com"]),
    );
  });

  it("sin variable da una lista vacía", () => {
    expect(cuentasDeLista(undefined)).toEqual(new Set());
    expect(cuentasDeLista("")).toEqual(new Set());
  });
});

describe("esDelProyecto", () => {
  it("reconoce las cuentas de servicio del proyecto, sin importar mayúsculas", () => {
    expect(esDelProyecto("diverger-validacion@mi-proyecto.iam.gserviceaccount.com", "mi-proyecto")).toBe(true);
    expect(esDelProyecto("X@MI-PROYECTO.IAM.GSERVICEACCOUNT.COM", "mi-proyecto")).toBe(true);
  });

  it("no confunde con ellas las de otro proyecto cuyo nombre acaba igual, ni sin proyecto", () => {
    expect(esDelProyecto("atacante@otro-mi-proyecto.iam.gserviceaccount.com", "mi-proyecto")).toBe(false);
    expect(esDelProyecto("atacante@otro-proyecto.iam.gserviceaccount.com", "mi-proyecto")).toBe(false);
    expect(esDelProyecto("diverger-validacion@mi-proyecto.iam.gserviceaccount.com", null)).toBe(false);
  });
});

describe("cuentaAutorizada", () => {
  const lista = cuentasDeLista(INVENTARIO);
  const proyecto = (id: string | null) => () => Promise.resolve(id);

  it("deja pasar a una persona aunque no esté en la lista", async () => {
    expect(await cuentaAutorizada("it@example.com", lista, proyecto(null))).toBe(true);
  });

  it("deja pasar a la cuenta de servicio del inventario", async () => {
    expect(await cuentaAutorizada(INVENTARIO, lista, proyecto(null))).toBe(true);
  });

  it("deja pasar a una cuenta de servicio del proyecto de la aplicación aunque no esté en la lista", async () => {
    expect(await cuentaAutorizada("diverger-validacion@mi-proyecto.iam.gserviceaccount.com", lista, proyecto("mi-proyecto"))).toBe(true);
  });

  it("rechaza la cuenta de servicio de otro proyecto con la audiencia correcta", async () => {
    expect(await cuentaAutorizada("atacante@otro-proyecto.iam.gserviceaccount.com", lista, proyecto("mi-proyecto"))).toBe(false);
  });

  it("sin lista ni proyecto rechaza todas las cuentas de servicio, también la del inventario", async () => {
    expect(await cuentaAutorizada(INVENTARIO, new Set(), proyecto(null))).toBe(false);
  });
});

describe("proyectoDeGcp", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("con GOOGLE_CLOUD_PROJECT lo usa sin preguntar a los metadatos", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    vi.stubGlobal("fetch", fetch);
    expect(await proyectoDeGcp(" mi-proyecto ")()).toBe("mi-proyecto");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sin él, pregunta una vez al servidor de metadatos con su cabecera y recuerda la respuesta", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("mi-proyecto")));
    vi.stubGlobal("fetch", fetch);
    const proyecto = proyectoDeGcp(undefined);
    expect(await proyecto()).toBe("mi-proyecto");
    expect(await proyecto()).toBe("mi-proyecto");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ "Metadata-Flavor": "Google" });
  });

  it("si los metadatos fallan o responden algo que no es un proyecto, da null", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>(() => Promise.reject(new Error("getaddrinfo ENOTFOUND"))));
    expect(await proyectoDeGcp("")()).toBeNull();
    vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("<html>", { status: 200 }))));
    expect(await proyectoDeGcp(undefined)()).toBeNull();
    vi.stubGlobal("fetch", vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("", { status: 404 }))));
    expect(await proyectoDeGcp(undefined)()).toBeNull();
  });
});
