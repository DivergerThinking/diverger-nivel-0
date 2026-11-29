import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { PrestamoEquipo } from "./PrestamoEquipo.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };
const EQUIPOS = [{ id: "e1", nombre: "Portátil 07", prestado: false }];

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

/** fetch que lista los equipos y responde al préstamo con lo que se le dé. */
function servidor(alPrestar: Response) {
  const fetch = vi.fn((ruta: string, opciones: { method: string }) =>
    Promise.resolve(opciones.method === "POST" ? alPrestar : respuesta(EQUIPOS)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

/** Elige el equipo en el selector por su `select` nativo oculto, que React Aria mantiene unido al desplegable. */
async function elegirEquipo(nombre: string): Promise<void> {
  const opcion = await screen.findByRole("option", { name: nombre, hidden: true });
  const selector = opcion.closest("select");
  if (!selector) throw new Error("El selector de equipos no tiene su select oculto");
  fireEvent.change(selector, { target: { value: (opcion as HTMLOptionElement).value } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Apuntar préstamo", () => {
  it("apunta el préstamo con el token de la sesión y enseña el equipo prestado a la persona hasta la fecha", async () => {
    const fetch = servidor(
      respuesta({ id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" }, 201),
    );
    render(<PrestamoEquipo sesion={SESION} />);
    await elegirEquipo("Portátil 07");
    fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: "2099-12-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect(await screen.findByText("Portátil 07: prestado a Ana Pérez hasta el 15 de diciembre de 2099")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos/e1/prestamo", {
      method: "POST",
      headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
      body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-12-15" }),
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("con la persona vacía enseña «Faltan la persona o la fecha de devolución» tal cual y ningún préstamo", async () => {
    servidor(respuesta({ error: "Faltan la persona o la fecha de devolución" }, 400));
    render(<PrestamoEquipo sesion={SESION} />);
    await elegirEquipo("Portátil 07");
    fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: "2099-12-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Faltan la persona o la fecha de devolución");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("con una fecha pasada apunta el préstamo y enseña la fecha de devolución tal cual", async () => {
    servidor(respuesta({ id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2020-11-20" }, 201));
    render(<PrestamoEquipo sesion={SESION} />);
    await elegirEquipo("Portátil 07");
    fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: "2020-11-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect(await screen.findByText("Portátil 07: prestado a Ana Pérez hasta el 20 de noviembre de 2020")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("con una fecha que la API rechaza enseña «La fecha de devolución no es válida» tal cual y ningún préstamo", async () => {
    servidor(respuesta({ error: "La fecha de devolución no es válida" }, 400));
    render(<PrestamoEquipo sesion={SESION} />);
    await elegirEquipo("Portátil 07");
    fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "Ana Pérez" } });
    fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: "2099-02-30" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("La fecha de devolución no es válida");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("con un equipo ya prestado enseña «El equipo ya está prestado» tal cual y ningún préstamo", async () => {
    servidor(respuesta({ error: "El equipo ya está prestado" }, 409));
    render(<PrestamoEquipo sesion={SESION} />);
    await elegirEquipo("Portátil 07");
    fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "Luis Gómez" } });
    fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: "2099-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("El equipo ya está prestado");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sin elegir equipo no llama a la API del préstamo y pide elegirlo", async () => {
    const fetch = servidor(respuesta({}, 201));
    render(<PrestamoEquipo sesion={SESION} />);
    fireEvent.click(screen.getByRole("button", { name: "Apuntar préstamo" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Elige el equipo que se presta");
    expect(fetch.mock.calls.filter(([, opciones]) => opciones.method === "POST")).toHaveLength(0);
  });
});
