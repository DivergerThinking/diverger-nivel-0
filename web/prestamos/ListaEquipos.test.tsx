import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../App.js";
import type { Sesion } from "../pantallas.js";
import type { BotonDeGoogle } from "../sesion.js";
import { ListaEquipos } from "./ListaEquipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };

const EQUIPOS = [
  { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
  { id: "e2", nombre: "Proyector sala 2", prestado: false },
];

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

function fila(nombre: string): string {
  return screen.getByText(nombre).closest('[role="row"]')?.textContent ?? "";
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Lista de equipos (HU-API-01)", () => {
  it("pide la lista con el token de la sesión y enseña cada equipo con su estado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<ListaEquipos sesion={SESION} />);
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(fila("Portátil 07")).toBe("Portátil 07PrestadoAna Pérez2099-11-20Devolver «Portátil 07»");
    expect(fila("Proyector sala 2")).toBe("Proyector sala 2LibreDevolver «Proyector sala 2»");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("sin equipos dados de alta lo dice", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<ListaEquipos sesion={SESION} />);
    expect(await screen.findByText("No hay equipos dados de alta.")).toBeTruthy();
  });

  it("si la API no acepta la sesión, no enseña ningún equipo y pide iniciar sesión con Google", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<ListaEquipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("la pantalla está en la lista del contexto con su id y la ve cualquiera con sesión", () => {
    expect(pantallas).toContainEqual({ id: "prestamos-lista", titulo: "Lista de equipos", Componente: ListaEquipos });
  });
});

describe("apuntar una devolución desde la lista (HU-PRE-02)", () => {
  /** Una API falsa: GET /api/equipos responde la lista del momento y la devolución responde lo que diga el test. */
  function servidor(devolucion: () => Response, listas: unknown[][]) {
    let vez = 0;
    const fetch = vi.fn((url: string, opciones: { method: string }) => {
      if (opciones.method === "POST" && url.endsWith("/devolucion")) return Promise.resolve(devolucion());
      const lista = listas[Math.min(vez, listas.length - 1)];
      vez += 1;
      return Promise.resolve(respuesta(lista));
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  it("apunta la devolución de «Portátil 07» con el token de la sesión y la lista lo enseña libre", async () => {
    const libre = { id: "e1", nombre: "Portátil 07", prestado: false };
    const fetch = servidor(() => respuesta(libre), [EQUIPOS, [libre, EQUIPOS[1]]]);
    render(<ListaEquipos sesion={SESION} />);
    fireEvent.click(await screen.findByRole("button", { name: "Devolver «Portátil 07»" }));
    expect((await screen.findByRole("status")).textContent).toBe("«Portátil 07» devuelto: ya está libre.");
    expect(fetch).toHaveBeenCalledWith("/api/equipos/e1/devolucion", { method: "POST", headers: { authorization: "Bearer token-de-it" } });
    await vi.waitFor(() => {
      expect(fila("Portátil 07")).toBe("Portátil 07LibreDevolver «Portátil 07»");
    });
  });

  it.each([
    [409, "El equipo no está prestado", "Devolver «Proyector sala 2»"],
    [404, "No existe el equipo", "Devolver «Portátil 07»"],
  ])("si la API responde %i, enseña «%s» tal cual", async (status, mensaje, boton) => {
    servidor(() => respuesta({ error: mensaje }, status), [EQUIPOS]);
    render(<ListaEquipos sesion={SESION} />);
    fireEvent.click(await screen.findByRole("button", { name: boton }));
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("entrar con la cuenta de Google (HU-API-01)", () => {
  function servidor(llamadas: string[]) {
    vi.stubGlobal("fetch", (url: string) => {
      llamadas.push(url);
      if (url === "/api/config") return Promise.resolve(respuesta({ googleClientId: "cliente" }));
      if (url === "/api/yo") return Promise.resolve(respuesta(SESION.persona));
      return Promise.resolve(respuesta(EQUIPOS));
    });
  }

  it("un técnico de IT con el correo verificado inicia sesión con Google y ve la lista de equipos", async () => {
    servidor([]);
    const boton: BotonDeGoogle = (_elemento, _clientId, alEntrar) => {
      alEntrar("token-de-it");
      return Promise.resolve();
    };
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(screen.getByText("Proyector sala 2")).toBeTruthy();
  });

  it("sin sesión no ve ningún equipo y se le pide iniciar sesión con Google", async () => {
    const llamadas: string[] = [];
    servidor(llamadas);
    const boton = vi.fn<BotonDeGoogle>(() => Promise.resolve());
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    await vi.waitFor(() => {
      expect(boton).toHaveBeenCalled();
    });
    expect(screen.queryByText("Portátil 07")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Lista de equipos" })).toBeNull();
    expect(llamadas).not.toContain("/api/equipos");
  });
});
