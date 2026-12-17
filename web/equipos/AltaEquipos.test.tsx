import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { AltaEquipos } from "./AltaEquipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };
const ID = "11111111-1111-4111-8111-111111111111";

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

/** Simula la API: el alta con la respuesta dada y la lista de equipos con la suya. */
function simularApi(alta: Response, lista: Response = respuesta([])) {
  const fetch = vi.fn((_ruta: string, opciones?: RequestInit) => Promise.resolve(opciones?.method === "POST" ? alta : lista));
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
  it("da de alta «Portátil 07» con el token de la sesión y lo enseña sin prestar", async () => {
    const fetch = simularApi(
      respuesta({ id: ID, nombre: "Portátil 07", prestado: false }, 201),
      respuesta([{ id: ID, nombre: "Portátil 07", prestado: false }]),
    );
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    const tabla = await screen.findByRole("grid", { name: "Equipos dados de alta" });
    const fila = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(fila && within(fila).getByText("Sin prestar")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", {
      method: "POST",
      headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
      body: JSON.stringify({ nombre: "Portátil 07" }),
    });
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-ana" } });
  });

  it("si la lista de equipos no responde, enseña el equipo creado sin prestar", async () => {
    simularApi(respuesta({ id: ID, nombre: "Portátil 07", prestado: false }, 201), respuesta({ error: "No existe." }, 404));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    expect(await screen.findByText("Portátil 07")).toBeTruthy();
    expect(await screen.findByText("Sin prestar")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("con el nombre repetido enseña «Ya hay un equipo con ese nombre» tal cual", async () => {
    simularApi(respuesta({ error: "Ya hay un equipo con ese nombre" }, 409));
    render(<AltaEquipos sesion={SESION} />);
    darDeAlta("Portátil 07");
    expect((await screen.findByRole("alert")).textContent).toBe("Ya hay un equipo con ese nombre");
    expect(screen.queryByText("Sin prestar")).toBeNull();
  });

  it("deja enviar el nombre vacío y enseña «Falta el nombre del equipo» de la API", async () => {
    const fetch = simularApi(respuesta({ error: "Falta el nombre del equipo" }, 400));
    render(<AltaEquipos sesion={SESION} />);
    fireEvent.submit(screen.getByRole("form", { name: "Dar de alta un equipo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Falta el nombre del equipo");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", expect.objectContaining({ method: "POST", body: JSON.stringify({ nombre: "" }) }));
  });

  it("lleva las marcas del contrato de pantallas", () => {
    render(<AltaEquipos sesion={SESION} />);
    expect(screen.getByRole("form", { name: "Dar de alta un equipo" }).getAttribute("data-operacion")).toBe("equipos.crearEquipo");
    expect(screen.getByLabelText("Nombre del equipo").getAttribute("name")).toBe("nombre");
  });

  it("se exporta como «equipos-alta», visible solo si responde GET /api/equipos", async () => {
    const [pantalla] = pantallas;
    expect(pantalla?.id).toBe("equipos-alta");
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    expect(await pantalla?.visible?.(SESION)).toBe(false);
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    expect(await pantalla?.visible?.(SESION)).toBe(true);
  });
});
