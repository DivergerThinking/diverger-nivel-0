import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { PrestarEquipo } from "./PrestarEquipo.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };

const LIBRE = { id: "e1", nombre: "Portátil 07", prestado: false };
const PRESTADO = { id: "e2", nombre: "Proyector sala 2", prestado: true, persona: "Luis Gómez", devolucion: "2099-12-01" };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

/** Una API falsa: GET /api/equipos responde la lista y el préstamo responde lo que diga el test. */
function servidor(prestamo: () => Response, lista: unknown[] = [LIBRE, PRESTADO]) {
  const fetch = vi.fn((url: string, opciones: { method: string }) =>
    Promise.resolve(opciones.method === "POST" && url.endsWith("/prestamo") ? prestamo() : respuesta(lista)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function prestar(persona: string, devolucion: string) {
  await screen.findByRole("form", { name: "Prestar un equipo" });
  fireEvent.change(screen.getByLabelText(/Persona/), { target: { value: persona } });
  fireEvent.change(screen.getByLabelText(/Fecha de devolución/), { target: { value: devolucion } });
  fireEvent.submit(screen.getByRole("form", { name: "Prestar un equipo" }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Prestar un equipo (HU-PRE-01)", () => {
  it("ofrece solo los equipos libres, con el primero ya elegido", async () => {
    servidor(() => respuesta({}, 500));
    render(<PrestarEquipo sesion={SESION} />);
    await screen.findByRole("form", { name: "Prestar un equipo" });
    expect(screen.getByRole("button", { name: /Equipo/ }).textContent).toContain("Portátil 07");
    expect(screen.queryByText("Proyector sala 2")).toBeNull();
  });

  it("presta el equipo a Ana Pérez hasta el 2099-11-20 con el token de la sesión y lo confirma", async () => {
    const fetch = servidor(() => respuesta({ ...LIBRE, prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }, 201));
    render(<PrestarEquipo sesion={SESION} />);
    await prestar("Ana Pérez", "2099-11-20");
    expect((await screen.findByRole("status")).textContent).toBe("«Portátil 07» prestado a Ana Pérez hasta el 2099-11-20.");
    expect(fetch).toHaveBeenCalledWith("/api/equipos/e1/prestamo", {
      method: "POST",
      headers: { authorization: "Bearer token-de-it", "content-type": "application/json" },
      body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-11-20" }),
    });
  });

  it("acepta una fecha de devolución pasada: 2020-01-15", async () => {
    servidor(() => respuesta({ ...LIBRE, prestado: true, persona: "Ana Pérez", devolucion: "2020-01-15" }, 201));
    render(<PrestarEquipo sesion={SESION} />);
    await prestar("Ana Pérez", "2020-01-15");
    expect((await screen.findByRole("status")).textContent).toBe("«Portátil 07» prestado a Ana Pérez hasta el 2020-01-15.");
  });

  it.each([
    [400, "La fecha de devolución no es válida"],
    [400, "Faltan la persona o la fecha de devolución"],
    [409, "El equipo ya está prestado"],
    [404, "No existe el equipo"],
  ])("si la API responde %i, enseña «%s» tal cual", async (status, mensaje) => {
    servidor(() => respuesta({ error: mensaje }, status));
    render(<PrestarEquipo sesion={SESION} />);
    await prestar("Ana Pérez", "2099-11-20");
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sin equipos libres lo dice y no enseña el formulario", async () => {
    servidor(() => respuesta({}, 500), [PRESTADO]);
    render(<PrestarEquipo sesion={SESION} />);
    expect(await screen.findByText("No hay equipos libres para prestar.")).toBeTruthy();
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("si la API no acepta la sesión, enseña su mensaje y ningún equipo", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<PrestarEquipo sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("la pantalla está en la lista del contexto con su id y la ve cualquiera con sesión", () => {
    expect(pantallas).toContainEqual({ id: "prestamos-prestar", titulo: "Prestar un equipo", Componente: PrestarEquipo });
  });
});
