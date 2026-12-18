import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { AltaEquipos } from "./AltaEquipos.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

function darDeAlta(nombre: string) {
  fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: nombre } });
  enviar();
}

function enviar() {
  fireEvent.submit(screen.getByRole("form", { name: "Dar de alta un equipo" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Alta de equipos", () => {
  it("lleva las marcas del contrato de pantallas", () => {
    render(<AltaEquipos sesion={SESION} />);
    const formulario = screen.getByRole("form", { name: "Dar de alta un equipo" });
    expect(formulario.getAttribute("data-operacion")).toBe("equipos.crearEquipo");
    expect(screen.getByLabelText("Nombre del equipo").getAttribute("name")).toBe("nombre");
  });

  it("da de alta el equipo con el token de la sesión y lo enseña no prestado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta({ id: "portátil 07", nombre: "Portátil 07", prestado: false }, 201)));
    vi.stubGlobal("fetch", fetch);
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    expect((await screen.findByRole("status")).textContent).toContain("Portátil 07");
    expect(screen.getByText("No prestado")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", {
      method: "POST",
      headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
      body: JSON.stringify({ nombre: "Portátil 07" }),
    });
  });

  it("enseña «Ya hay un equipo con ese nombre» si el nombre se repite", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Ya hay un equipo con ese nombre" }, 409)));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta(" portátil 07 ");
    expect((await screen.findByRole("alert")).textContent).toBe("Ya hay un equipo con ese nombre");
  });

  it("enseña «Falta el nombre del equipo» si el nombre está vacío", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Falta el nombre del equipo" }, 400)));
    render(<AltaEquipos sesion={SESION} />);
    enviar();
    expect((await screen.findByRole("alert")).textContent).toBe("Falta el nombre del equipo");
  });
});
