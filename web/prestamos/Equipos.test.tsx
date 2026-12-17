import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App.js";
import type { Sesion } from "../pantallas.js";
import type { BotonDeGoogle } from "../sesion.js";
import { Equipos, SIN_EQUIPOS } from "./Equipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };
const PORTATIL = "11111111-1111-4111-8111-111111111111";
const PROYECTOR = "22222222-2222-4222-8222-222222222222";
const EQUIPOS = [
  { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
  { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
];

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Equipos", () => {
  it("pide los equipos con el token de la sesión y los enseña con su estado", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    const prestado = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(prestado && within(prestado).getByText("Prestado")).toBeTruthy();
    expect(prestado && within(prestado).getByText("Ana Pérez")).toBeTruthy();
    expect(prestado && within(prestado).getByText("20/11/2099")).toBeTruthy();
    const libre = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    expect(libre && within(libre).getByText("Sin prestar")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("lleva la marca de prestamos.listarEquipos en la tabla", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta(EQUIPOS)));
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await within(tabla).findByText("Portátil 07");
    expect(tabla.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  it("sin equipos enseña el aviso con la marca de prestamos.listarEquipos", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<Equipos sesion={SESION} />);
    const vacia = await screen.findByText(SIN_EQUIPOS);
    expect(vacia.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  it("si la API responde sin sesión, enseña «Inicia sesión con Google.» tal cual y ningún equipo", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<Equipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("se exporta como «prestamos-equipos», visible para cualquiera con la sesión iniciada", () => {
    const [pantalla] = pantallas;
    expect(pantalla?.id).toBe("prestamos-equipos");
    expect(pantalla?.visible).toBeUndefined();
  });
});

describe("entrar con la cuenta de Google (HU-ACC-01)", () => {
  it("al iniciar sesión con «it@example.com», ve la pantalla de los equipos de la oficina", async () => {
    vi.stubGlobal("fetch", (url: string) =>
      Promise.resolve(
        url === "/api/config" ? respuesta({ googleClientId: "cliente" })
          : url === "/api/yo" ? respuesta({ email: "it@example.com", nombre: "IT" })
            : respuesta(EQUIPOS),
      ),
    );
    const boton: BotonDeGoogle = (_elemento, _clientId, alEntrar) => {
      alEntrar("token-de-it");
      return Promise.resolve();
    };
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    expect(await within(tabla).findByText("Proyector sala 2")).toBeTruthy();
    expect(tabla.closest("[data-pantalla]")?.getAttribute("data-pantalla")).toBe("prestamos-equipos");
    expect(screen.queryByText("Inicia sesión con Google.")).toBeNull();
  });

  it("sin sesión, ve la opción de iniciar sesión con Google y ningún equipo", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(respuesta({ googleClientId: "cliente" })));
    vi.stubGlobal("fetch", fetch);
    const boton = vi.fn<BotonDeGoogle>(() => Promise.resolve());
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    expect(screen.getByText("Inicia sesión con Google.")).toBeTruthy();
    await waitFor(() => { expect(boton).toHaveBeenCalled(); });
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByText(SIN_EQUIPOS)).toBeNull();
    expect(fetch).not.toHaveBeenCalledWith("/api/equipos", expect.anything());
  });
});
