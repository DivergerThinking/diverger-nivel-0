import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { AltaEquipos } from "./AltaEquipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };
const ID = "6f1c2a4e-9b7d-4c3a-8e2f-1a2b3c4d5e6f";

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

/** Simula la API: el alta responde con «alta» y la lista con «lista». */
function simularApi(alta: Response, lista: Response = respuesta([])) {
  const fetch = vi.fn((_ruta: string, opciones: RequestInit) => Promise.resolve(opciones.method === "POST" ? alta : lista));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function darDeAlta(nombre: string) {
  fireEvent.change(screen.getByLabelText("Nombre del equipo"), { target: { value: nombre } });
  fireEvent.submit(screen.getByRole("form", { name: "Dar de alta un equipo" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Alta de equipos", () => {
  it("da de alta el equipo con el token de la sesión y lo enseña como libre en la lista que vuelve a pedir", async () => {
    const fetch = simularApi(
      respuesta({ id: ID, nombre: "Portátil 07", prestado: false }, 201),
      respuesta([{ id: ID, nombre: "Portátil 07", prestado: false }]),
    );
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(await screen.findByText("Libre")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", {
      method: "POST",
      headers: { authorization: "Bearer token-de-it", "content-type": "application/json" },
      body: JSON.stringify({ nombre: "Portátil 07" }),
    });
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("si la lista no responde, enseña como libre el equipo que acaba de dar de alta", async () => {
    simularApi(respuesta({ id: ID, nombre: "Portátil 07", prestado: false }, 201), respuesta({ error: "No existe." }, 404));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(await screen.findByText("Libre")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("envía el nombre vacío y enseña «Falta el nombre del equipo» tal cual", async () => {
    const fetch = simularApi(respuesta({ error: "Falta el nombre del equipo" }, 400));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("");
    expect((await screen.findByRole("alert")).textContent).toBe("Falta el nombre del equipo");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[1].body).toBe(JSON.stringify({ nombre: "" }));
  });

  it("enseña «Ya hay un equipo con ese nombre» tal cual con un nombre repetido", async () => {
    simularApi(respuesta({ error: "Ya hay un equipo con ese nombre" }, 409));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta(" portátil 07 ");
    expect((await screen.findByRole("alert")).textContent).toBe("Ya hay un equipo con ese nombre");
    expect(screen.queryByText("Libre")).toBeNull();
  });

  it("lleva las marcas del contrato de pantallas", () => {
    render(<AltaEquipos sesion={SESION} />);
    expect(screen.getByRole("form", { name: "Dar de alta un equipo" }).getAttribute("data-operacion")).toBe("equipos.crearEquipo");
    expect(screen.getByLabelText("Nombre del equipo").getAttribute("name")).toBe("nombre");
    expect(document.querySelector('[data-operacion="prestamos.listarEquipos"]')).not.toBeNull();
  });

  it("solo la ve quien puede pedir la lista de equipos", async () => {
    const pantalla = pantallas.find((p) => p.id === "equipos-alta");
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    expect(await pantalla?.visible?.(SESION)).toBe(true);
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    expect(await pantalla?.visible?.(SESION)).toBe(false);
  });
});
