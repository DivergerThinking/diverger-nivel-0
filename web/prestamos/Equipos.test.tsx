import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

/** La fila del equipo en la tabla de equipos: su nombre también sale en el selector del préstamo. */
async function filaDe(texto: string): Promise<HTMLElement> {
  const tabla = await screen.findByRole("grid", { name: "Equipos" });
  return (await within(tabla).findByText(texto)).closest('[role="row"]') as HTMLElement;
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
    expect(await filaDe("Portátil 07")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("con la sesión iniciada de una cuenta de servicio enseña la sesión y la tabla de equipos con su marca", async () => {
    const cuenta: Sesion = { token: "token-de-validacion", persona: { email: "diverger-validacion@proyecto.iam.gserviceaccount.com", nombre: "Validación" } };
    simularApi(respuesta([{ id: PORTATIL, nombre: "Portátil 07", prestado: false }]));
    render(<Equipos sesion={cuenta} />);
    expect(screen.getByText("Sesión iniciada como diverger-validacion@proyecto.iam.gserviceaccount.com")).toBeTruthy();
    expect(await filaDe("Portátil 07")).toBeTruthy();
    expect(document.querySelector('[data-operacion="prestamos.listarEquipos"]')).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("enseña cada equipo con su estado y, en los prestados, la persona y la fecha como DD/MM/AAAA", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    const portatil = await filaDe("Portátil 07");
    expect(within(portatil).getByText("Prestado")).toBeTruthy();
    expect(within(portatil).getByText("Ana Pérez")).toBeTruthy();
    expect(within(portatil).getByText("20/11/2099")).toBeTruthy();
    const proyector = await filaDe("Proyector sala 2");
    expect(within(proyector).getByText("Libre")).toBeTruthy();
  });

  it("con «Portátil 07» y «Proyector sala 2» libres enseña los dos como libres (HU-EQU-02)", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: false },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    for (const nombre of ["Portátil 07", "Proyector sala 2"]) {
      const fila = await filaDe(nombre);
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
    await filaDe("Portátil 07");
    expect(document.querySelector('[data-operacion="prestamos.listarEquipos"]')).not.toBeNull();
  });

  it("sin equipos libres no enseña el formulario de préstamo", async () => {
    simularApi(respuesta([{ id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]));
    render(<Equipos sesion={SESION} />);
    expect(await screen.findByText("Ana Pérez")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Prestar un equipo" })).toBeNull();
  });

  it("la ve cualquier persona con la sesión iniciada", () => {
    const pantalla = pantallas.find((p) => p.id === "prestamos-equipos");
    expect(pantalla?.Componente).toBe(Equipos);
    expect(pantalla?.visible).toBeUndefined();
  });
});

describe("pantalla Equipos: ver los equipos prestados (HU-PRE-02)", () => {
  it("con «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20 lo enseña como prestado, con «Ana Pérez» y «20/11/2099»", async () => {
    simularApi(respuesta([{ id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }]));
    render(<Equipos sesion={SESION} />);
    const fila = await filaDe("Portátil 07");
    expect(await within(fila).findByText("Prestado")).toBeTruthy();
    expect(within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(within(fila).queryByText("2099-11-20")).toBeNull();
  });

  it("los libres no enseñan persona ni fecha de devolución", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    const proyector = await filaDe("Proyector sala 2");
    expect(await within(proyector).findByText("Libre")).toBeTruthy();
    expect(within(proyector).queryByText("Ana Pérez")).toBeNull();
    expect(within(proyector).queryByText("20/11/2099")).toBeNull();
  });

  it("si la API rechaza la sesión, enseña «Inicia sesión con Google.» y ni «Portátil 07» ni «Ana Pérez»", async () => {
    simularApi(respuesta({ error: "Inicia sesión con Google." }, 401));
    render(<Equipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByText("Portátil 07")).toBeNull();
    expect(screen.queryByText("Ana Pérez")).toBeNull();
  });
});

const LIBRE = { id: PORTATIL, nombre: "Portátil 07", prestado: false };
const prestadoA = (persona: string, devolucion: string) => ({ id: PORTATIL, nombre: "Portátil 07", prestado: true, persona, devolucion });

/**
 * Simula la API del préstamo: cada GET /api/equipos responde con la siguiente lista de «listas» (la última se repite) y
 * cada POST con «prestamo». Cada llamada recibe una respuesta nueva, porque el cuerpo de una Response solo se lee una vez.
 */
function simularPrestamo(listas: unknown[], prestamo: () => Response) {
  let pedidas = 0;
  const fetch = vi.fn((_ruta: string, opciones: RequestInit) => {
    if (opciones.method === "POST") return Promise.resolve(prestamo());
    const lista = listas[Math.min(pedidas, listas.length - 1)];
    pedidas += 1;
    return Promise.resolve(respuesta(lista));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function apuntarPrestamo(persona: string, devolucion: string) {
  const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
  fireEvent.change(within(formulario).getByLabelText("Persona"), { target: { value: persona } });
  fireEvent.change(within(formulario).getByLabelText("Fecha de devolución"), { target: { value: devolucion } });
  fireEvent.submit(formulario);
}

describe("pantalla Equipos: apuntar un préstamo (HU-PRE-01)", () => {
  it("presta «Portátil 07» a «Ana Pérez» hasta el 20/11/2099 con el token de la sesión y lo enseña como prestado", async () => {
    const fetch = simularPrestamo([[LIBRE], [prestadoA("Ana Pérez", "2099-11-20")]], () => respuesta(prestadoA("Ana Pérez", "2099-11-20"), 201));
    render(<Equipos sesion={SESION} />);
    await apuntarPrestamo("Ana Pérez", "2099-11-20");
    expect(await screen.findByText("Prestado")).toBeTruthy();
    const fila = await filaDe("Portátil 07");
    expect(within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(`/api/equipos/${PORTATIL}/prestamo`, {
      method: "POST",
      headers: { authorization: "Bearer token-de-it", "content-type": "application/json" },
      body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-11-20" }),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("con la sesión de la cuenta de validación presta «Portátil 07» a «Ana Pérez» hasta el 20/11/2099 y lo ve como prestado (P-08)", async () => {
    const cuenta: Sesion = { token: "token-de-validacion", persona: { email: "diverger-validacion@diverger-exp-harness.iam.gserviceaccount.com", nombre: "Validación" } };
    const fetch = simularPrestamo([[LIBRE], [prestadoA("Ana Pérez", "2099-11-20")]], () => respuesta(prestadoA("Ana Pérez", "2099-11-20"), 201));
    render(<Equipos sesion={cuenta} />);
    expect(within(await filaDe("Portátil 07")).getByText("Libre")).toBeTruthy();
    await apuntarPrestamo("Ana Pérez", "2099-11-20");
    expect(await screen.findByText("Prestado")).toBeTruthy();
    const fila = await filaDe("Portátil 07");
    expect(within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetch.mock.calls.find(([, o]) => o.method === "POST")?.[1].headers).toEqual({
      authorization: "Bearer token-de-validacion",
      "content-type": "application/json",
    });
  });

  it("con la fecha pasada 15/01/2026 envía esa fecha y enseña «Portátil 07» como prestado", async () => {
    const fetch = simularPrestamo([[LIBRE], [prestadoA("Ana Pérez", "2026-01-15")]], () => respuesta(prestadoA("Ana Pérez", "2026-01-15"), 201));
    render(<Equipos sesion={SESION} />);
    await apuntarPrestamo("Ana Pérez", "2026-01-15");
    expect(await screen.findByText("15/01/2026")).toBeTruthy();
    expect(within(await filaDe("Portátil 07")).getByText("Prestado")).toBeTruthy();
    expect(fetch.mock.calls.find(([, o]) => o.method === "POST")?.[1].body).toBe(JSON.stringify({ persona: "Ana Pérez", devolucion: "2026-01-15" }));
  });

  it("sin persona envía el préstamo incompleto, enseña «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue libre", async () => {
    const fetch = simularPrestamo([[LIBRE]], () => respuesta({ error: "Faltan la persona o la fecha de devolución" }, 400));
    render(<Equipos sesion={SESION} />);
    await apuntarPrestamo("", "2099-11-20");
    expect((await screen.findByRole("alert")).textContent).toBe("Faltan la persona o la fecha de devolución");
    expect(fetch.mock.calls.find(([, o]) => o.method === "POST")?.[1].body).toBe(JSON.stringify({ persona: "", devolucion: "2099-11-20" }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(3);
    });
    expect(within(await filaDe("Portátil 07")).getByText("Libre")).toBeTruthy();
  });

  it("sin fecha de devolución enseña «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue libre", async () => {
    const fetch = simularPrestamo([[LIBRE]], () => respuesta({ error: "Faltan la persona o la fecha de devolución" }, 400));
    render(<Equipos sesion={SESION} />);
    await apuntarPrestamo("Ana Pérez", "");
    expect((await screen.findByRole("alert")).textContent).toBe("Faltan la persona o la fecha de devolución");
    expect(fetch.mock.calls.find(([, o]) => o.method === "POST")?.[1].body).toBe(JSON.stringify({ persona: "Ana Pérez", devolucion: "" }));
    expect(within(await filaDe("Portátil 07")).getByText("Libre")).toBeTruthy();
  });

  it("si «Portátil 07» ya está prestado a «Ana Pérez», enseña «El equipo ya está prestado» y la lista vuelta a pedir lo enseña prestado a ella", async () => {
    simularPrestamo([[LIBRE], [prestadoA("Ana Pérez", "2099-11-20")]], () => respuesta({ error: "El equipo ya está prestado" }, 409));
    render(<Equipos sesion={SESION} />);
    await apuntarPrestamo("Luis Gil", "2099-12-01");
    expect((await screen.findByRole("alert")).textContent).toBe("El equipo ya está prestado");
    const fila = (await screen.findByText("Ana Pérez")).closest('[role="row"]') as HTMLElement;
    expect(within(fila).getByText("Portátil 07")).toBeTruthy();
    expect(within(fila).getByText("Prestado")).toBeTruthy();
    expect(screen.queryByText("Luis Gil")).toBeNull();
  });

  it("presta el equipo libre que elige la persona", async () => {
    const fetch = simularPrestamo(
      [[LIBRE, { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false }]],
      () => respuesta({ id: PROYECTOR, nombre: "Proyector sala 2", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" }, 201),
    );
    render(<Equipos sesion={SESION} />);
    await screen.findByRole("form", { name: "Prestar un equipo" });
    const selector = document.querySelector<HTMLSelectElement>('select[name="id"]');
    expect(selector?.value).toBe(PORTATIL);
    if (selector) fireEvent.change(selector, { target: { value: PROYECTOR } });
    await apuntarPrestamo("Ana Pérez", "2099-11-20");
    await waitFor(() => {
      expect(fetch.mock.calls.find(([, o]) => o.method === "POST")?.[0]).toBe(`/api/equipos/${PROYECTOR}/prestamo`);
    });
  });

  it("lleva las marcas del contrato de pantallas en el formulario y sus campos", async () => {
    simularPrestamo([[LIBRE]], () => respuesta({}, 201));
    render(<Equipos sesion={SESION} />);
    const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
    expect(formulario.getAttribute("data-operacion")).toBe("prestamos.prestarEquipo");
    expect(within(formulario).getByLabelText("Persona").getAttribute("name")).toBe("persona");
    expect(within(formulario).getByLabelText("Fecha de devolución").getAttribute("name")).toBe("devolucion");
    expect(within(formulario).getByLabelText("Fecha de devolución").getAttribute("type")).toBe("date");
    expect(formulario.querySelector('select[name="id"]')).not.toBeNull();
  });
});

describe("pantalla Equipos: apuntar una devolución (HU-PRE-03)", () => {
  it("devuelve «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099 con el token de la sesión y lo enseña libre, sin persona ni fecha", async () => {
    const fetch = simularPrestamo([[prestadoA("Ana Pérez", "2099-11-20")], [LIBRE]], () => respuesta(LIBRE));
    render(<Equipos sesion={SESION} />);
    const fila = await filaDe("Portátil 07");
    fireEvent.click(await within(fila).findByRole("button", { name: "Devolver" }));
    expect(await screen.findByText("Libre")).toBeTruthy();
    const libre = await filaDe("Portátil 07");
    expect(within(libre).queryByText("Ana Pérez")).toBeNull();
    expect(within(libre).queryByText("20/11/2099")).toBeNull();
    expect(within(libre).queryByRole("button", { name: "Devolver" })).toBeNull();
    expect(fetch).toHaveBeenCalledWith(`/api/equipos/${PORTATIL}/devolucion`, { method: "POST", headers: { authorization: "Bearer token-de-it" } });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("si «Portátil 07» ya está devuelto, enseña «El equipo no está prestado» y la lista vuelta a pedir lo enseña libre", async () => {
    const fetch = simularPrestamo([[prestadoA("Ana Pérez", "2099-11-20")], [LIBRE]], () => respuesta({ error: "El equipo no está prestado" }, 409));
    render(<Equipos sesion={SESION} />);
    const fila = await filaDe("Portátil 07");
    fireEvent.click(await within(fila).findByRole("button", { name: "Devolver" }));
    expect((await screen.findByRole("alert")).textContent).toBe("El equipo no está prestado");
    expect(await screen.findByText("Libre")).toBeTruthy();
    expect(within(await filaDe("Portátil 07")).queryByText("Ana Pérez")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("solo los equipos prestados llevan el botón de devolver, con la marca de su operación", async () => {
    simularApi(respuesta([
      { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
      { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
    ]));
    render(<Equipos sesion={SESION} />);
    const boton = await within(await filaDe("Portátil 07")).findByRole("button", { name: "Devolver" });
    expect(boton.getAttribute("data-operacion")).toBe("prestamos.devolverEquipo");
    expect(within(await filaDe("Proyector sala 2")).queryByRole("button", { name: "Devolver" })).toBeNull();
  });
});
