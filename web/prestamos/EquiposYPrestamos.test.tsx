import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { EquiposYPrestamos } from "./EquiposYPrestamos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

const EQUIPOS = [
  { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
  { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Equipos y préstamos", () => {
  it("está en la lista de pantallas del contexto, para cualquiera con sesión", () => {
    expect(pantallas.map((p) => ({ id: p.id, visible: p.visible }))).toEqual([{ id: "prestamos-equipos", visible: undefined }]);
  });

  it("enseña la cuenta con la que se ha entrado", () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<EquiposYPrestamos sesion={SESION} />);
    expect(screen.getByText("Has entrado como ana@example.com.")).toBeTruthy();
  });

  it("pide los equipos con el token de la sesión y los enseña con su estado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<EquiposYPrestamos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos" });
    expect(tabla.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
    const prestado = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(prestado?.textContent).toContain("Prestado");
    expect(prestado?.textContent).toContain("Ana Pérez");
    expect(prestado?.textContent).toContain("2099-11-20");
    const libre = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    expect(libre?.textContent).toContain("Libre");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-ana" } });
  });

  it("sin equipos, enseña la lista vacía con la marca de su operación", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<EquiposYPrestamos sesion={SESION} />);
    const vacia = await screen.findByText("No hay equipos dados de alta.");
    expect(vacia.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  it("enseña «Inicia sesión con Google.» si la API rechaza la sesión", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<EquiposYPrestamos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
  });
});
