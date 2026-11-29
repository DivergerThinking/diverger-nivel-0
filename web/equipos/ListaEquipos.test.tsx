import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { fechaLarga, ListaEquipos } from "./ListaEquipos.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("fechaLarga", () => {
  it("escribe la fecha con el mes en letra", () => {
    expect(fechaLarga("2099-12-15")).toBe("15 de diciembre de 2099");
    expect(fechaLarga("2020-01-05")).toBe("5 de enero de 2020");
  });

  it("deja tal cual un texto que no es una fecha", () => {
    expect(fechaLarga("15/12/2099")).toBe("15/12/2099");
  });
});

describe("pantalla Equipos", () => {
  it("enseña los equipos con quién los tiene y hasta cuándo, pedidos con el token de la sesión", async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(
        respuesta([
          { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" },
          { id: "e2", nombre: "Proyector sala 2", prestado: false },
        ]),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    render(<ListaEquipos sesion={SESION} />);
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(screen.getByText("Ana Pérez")).toBeTruthy();
    expect(screen.getByText("15 de diciembre de 2099")).toBeTruthy();
    expect(screen.getByText("Proyector sala 2")).toBeTruthy();
    expect(screen.getByText("Prestado")).toBeTruthy();
    expect(screen.getByText("No prestado")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-ana" } });
  });

  it("sin equipos enseña «Todavía no hay equipos» y ninguno prestado", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<ListaEquipos sesion={SESION} />);
    expect(await screen.findByText("Todavía no hay equipos")).toBeTruthy();
    expect(screen.queryByText("Prestado")).toBeNull();
  });

  it("enseña el mensaje de error de la API tal cual y ningún equipo", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<ListaEquipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByText("Portátil 07")).toBeNull();
  });

  it("apunta la devolución con el token de la sesión y el equipo pasa a no prestado", async () => {
    const fetch = vi.fn((ruta: string) =>
      Promise.resolve(
        ruta === "/api/equipos"
          ? respuesta([{ id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" }])
          : respuesta({ id: "e1", nombre: "Portátil 07", prestado: false }),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    render(<ListaEquipos sesion={SESION} />);
    fireEvent.click(await screen.findByRole("button", { name: "Devolver Portátil 07" }));
    expect(await screen.findByText("No prestado")).toBeTruthy();
    expect(screen.queryByText("Ana Pérez")).toBeNull();
    expect(screen.queryByRole("button", { name: "Devolver Portátil 07" })).toBeNull();
    expect(fetch).toHaveBeenCalledWith("/api/equipos/e1/devolucion", { method: "POST", headers: { authorization: "Bearer token-de-ana" } });
  });

  it("no ofrece devolver un equipo que no está prestado", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([{ id: "e2", nombre: "Proyector sala 2", prestado: false }])));
    render(<ListaEquipos sesion={SESION} />);
    expect(await screen.findByText("Proyector sala 2")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each(["El equipo no está prestado", "No existe el equipo"])("si la devolución falla enseña «%s» tal cual", async (mensaje) => {
    vi.stubGlobal("fetch", (ruta: string) =>
      Promise.resolve(
        ruta === "/api/equipos"
          ? respuesta([{ id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" }])
          : respuesta({ error: mensaje }, mensaje === "No existe el equipo" ? 404 : 409),
      ),
    );
    render(<ListaEquipos sesion={SESION} />);
    fireEvent.click(await screen.findByRole("button", { name: "Devolver Portátil 07" }));
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
  });
});
