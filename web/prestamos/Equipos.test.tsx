import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { Equipos } from "./Equipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };
const PORTATIL = "6f1c2a4e-9b7d-4c3a-8e2f-1a2b3c4d5e6f";
const PROYECTOR = "0b8e3c1d-2f4a-4e6b-9c7d-8a1b2c3d4e5f";

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

function simularApi(lista: Response) {
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(lista));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Equipos", () => {
  it("enseña la sesión iniciada como «it@example.com» y pide los equipos con su token", async () => {
    const fetch = simularApi(respuesta([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]));
    render(<Equipos sesion={SESION} />);
    expect(screen.getByText("Sesión iniciada como it@example.com")).toBeTruthy();
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("enseña cada equipo con su estado y, en los prestados, la persona y la fecha como DD/MM/AAAA", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    const portatil = (await screen.findByText("Portátil 07")).closest('[role="row"]') as HTMLElement;
    expect(within(portatil).getByText("Prestado")).toBeTruthy();
    expect(within(portatil).getByText("Ana Pérez")).toBeTruthy();
    expect(within(portatil).getByText("20/11/2099")).toBeTruthy();
    const proyector = (await screen.findByText("Proyector sala 2")).closest('[role="row"]') as HTMLElement;
    expect(within(proyector).getByText("Libre")).toBeTruthy();
  });

  it("con «Portátil 07» y «Proyector sala 2» libres enseña los dos como libres (HU-EQU-02)", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: false },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    for (const nombre of ["Portátil 07", "Proyector sala 2"]) {
      const fila = (await screen.findByText(nombre)).closest('[role="row"]') as HTMLElement;
      expect(within(fila).getByText("Libre")).toBeTruthy();
      expect(within(fila).queryByText("Prestado")).toBeNull();
    }
  });

  it("sin equipos enseña «Todavía no hay equipos» con la marca de su operación y ninguna fila (HU-EQU-02)", async () => {
    simularApi(respuesta([]));
    render(<Equipos sesion={SESION} />);
    const vacia = await screen.findByText("Todavía no hay equipos");
    expect(vacia.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
    expect(screen.queryAllByRole("row")).toHaveLength(0);
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("si la API rechaza la sesión, enseña «Inicia sesión con Google.» tal cual y ningún equipo", async () => {
    simularApi(respuesta({ error: "Inicia sesión con Google." }, 401));
    render(<Equipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByText("Todavía no hay equipos")).toBeNull();
  });

  it("lleva la marca del contrato de pantallas en la tabla de equipos", async () => {
    simularApi(respuesta([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]));
    render(<Equipos sesion={SESION} />);
    await screen.findByText("Portátil 07");
    expect(document.querySelector('[data-operacion="prestamos.listarEquipos"]')).not.toBeNull();
  });

  it("la ve cualquier persona con la sesión iniciada", () => {
    const pantalla = pantallas.find((p) => p.id === "prestamos-equipos");
    expect(pantalla?.Componente).toBe(Equipos);
    expect(pantalla?.visible).toBeUndefined();
  });
});
