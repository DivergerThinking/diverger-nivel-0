import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { AltaEquipo } from "./AltaEquipo.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Alta de equipo", () => {
  it("da de alta el equipo con el token de la sesión y enseña su nombre como no prestado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta({ id: "e1", nombre: "Portátil 07", prestado: false }, 201)));
    vi.stubGlobal("fetch", fetch);
    render(<AltaEquipo sesion={SESION} />);
    fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: "Portátil 07" } });
    fireEvent.click(screen.getByRole("button", { name: "Dar de alta" }));
    expect(await screen.findByText("Portátil 07: no prestado")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", {
      method: "POST",
      headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
      body: JSON.stringify({ nombre: "Portátil 07" }),
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("con un nombre repetido enseña «Ya hay un equipo con ese nombre» tal cual y ningún equipo creado", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Ya hay un equipo con ese nombre" }, 409)));
    render(<AltaEquipo sesion={SESION} />);
    fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: " portátil 07 " } });
    fireEvent.click(screen.getByRole("button", { name: "Dar de alta" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Ya hay un equipo con ese nombre");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("con el nombre vacío enseña «Falta el nombre del equipo» tal cual y ningún equipo creado", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Falta el nombre del equipo" }, 400)));
    render(<AltaEquipo sesion={SESION} />);
    fireEvent.click(screen.getByRole("button", { name: "Dar de alta" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Falta el nombre del equipo");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
