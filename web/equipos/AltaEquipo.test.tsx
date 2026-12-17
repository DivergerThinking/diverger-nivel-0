import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { AltaEquipo } from "./AltaEquipo.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "it@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

function darDeAlta(nombre: string) {
  fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: nombre } });
  fireEvent.submit(screen.getByRole("form", { name: "Dar de alta un equipo" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Alta de equipos (HU-EQU-01)", () => {
  it("da de alta «Portátil 07» con el token de la sesión y lo enseña como no prestado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta({ id: "e-1", nombre: "Portátil 07", prestado: false }, 201)));
    vi.stubGlobal("fetch", fetch);
    render(<AltaEquipo sesion={SESION} />);
    darDeAlta("Portátil 07");
    const aviso = await screen.findByRole("status");
    expect(aviso.textContent).toContain("Portátil 07");
    expect(aviso.textContent).toContain("No prestado");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", {
      method: "POST",
      headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
      body: JSON.stringify({ nombre: "Portátil 07" }),
    });
  });

  it("se envía con el nombre vacío y enseña «Falta el nombre del equipo» tal cual", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta({ error: "Falta el nombre del equipo" }, 400)));
    vi.stubGlobal("fetch", fetch);
    render(<AltaEquipo sesion={SESION} />);
    darDeAlta("");
    expect((await screen.findByRole("alert")).textContent).toBe("Falta el nombre del equipo");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", expect.objectContaining({ body: JSON.stringify({ nombre: "" }) }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("enseña «Ya hay un equipo con ese nombre» tal cual si el nombre se repite", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Ya hay un equipo con ese nombre" }, 409)));
    render(<AltaEquipo sesion={SESION} />);
    darDeAlta(" portátil 07 ");
    expect((await screen.findByRole("alert")).textContent).toBe("Ya hay un equipo con ese nombre");
  });

  it("marca el formulario con su operación y el campo con su nombre del contrato", () => {
    render(<AltaEquipo sesion={SESION} />);
    const formulario = screen.getByRole("form", { name: "Dar de alta un equipo" });
    expect(formulario.getAttribute("data-operacion")).toBe("equipos.crearEquipo");
    expect(screen.getByLabelText("Nombre del equipo").getAttribute("name")).toBe("nombre");
  });
});
