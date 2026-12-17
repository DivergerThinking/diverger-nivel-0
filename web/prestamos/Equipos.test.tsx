import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App.js";
import type { Sesion } from "../pantallas.js";
import type { BotonDeGoogle } from "../sesion.js";
import { Equipos, SIN_EQUIPOS } from "./Equipos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-it", persona: { email: "it@example.com", nombre: "IT" } };
const PORTATIL = "11111111-1111-4111-8111-111111111111";
const PROYECTOR = "22222222-2222-4222-8222-222222222222";
const EQUIPOS = [
  { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
  { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
];

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Equipos", () => {
  it("pide los equipos con el token de la sesión y los enseña con su estado", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    const prestado = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(prestado && within(prestado).getByText("Prestado")).toBeTruthy();
    expect(prestado && within(prestado).getByText("Ana Pérez")).toBeTruthy();
    expect(prestado && within(prestado).getByText("20/11/2099")).toBeTruthy();
    const libre = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    expect(libre && within(libre).getByText("Sin prestar")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("lleva la marca de prestamos.listarEquipos en la tabla", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta(EQUIPOS)));
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await within(tabla).findByText("Portátil 07");
    expect(tabla.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  it("sin equipos enseña el aviso con la marca de prestamos.listarEquipos", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<Equipos sesion={SESION} />);
    const vacia = await screen.findByText(SIN_EQUIPOS);
    expect(vacia.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  it("si la API responde sin sesión, enseña «Inicia sesión con Google.» tal cual y ningún equipo", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<Equipos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("se exporta como «prestamos-equipos», visible para cualquiera con la sesión iniciada", () => {
    const [pantalla] = pantallas;
    expect(pantalla?.id).toBe("prestamos-equipos");
    expect(pantalla?.visible).toBeUndefined();
  });
});

describe("ver los equipos de la oficina (HU-EQU-02)", () => {
  it("con «Portátil 07» y «Proyector sala 2» sin prestar, ve los dos como equipos sin prestar", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        respuesta([
          { id: PORTATIL, nombre: "Portátil 07", prestado: false },
          { id: PROYECTOR, nombre: "Proyector sala 2", prestado: false },
        ]),
      ),
    );
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    for (const nombre of ["Portátil 07", "Proyector sala 2"]) {
      const fila = (await within(tabla).findByText(nombre)).closest("tr");
      expect(fila && within(fila).getByText("Sin prestar")).toBeTruthy();
      expect(fila && within(fila).queryByText("Prestado")).toBeNull();
    }
  });

  it("sin ningún equipo, ve la lista vacía y la opción de dar de alta uno", async () => {
    vi.stubGlobal("fetch", (url: string) =>
      Promise.resolve(
        url === "/api/config" ? respuesta({ googleClientId: "cliente" })
          : url === "/api/yo" ? respuesta({ email: "it@example.com", nombre: "IT" })
            : respuesta([]),
      ),
    );
    const boton: BotonDeGoogle = (_elemento, _clientId, alEntrar) => {
      alEntrar("token-de-it");
      return Promise.resolve();
    };
    // La entrada del alta la exporta el contexto «equipos»; aquí basta su título en el menú.
    const alta = { id: "equipos-alta", titulo: "Alta de equipos", Componente: () => null };
    render(<App botonDeGoogle={boton} pantallas={[...pantallas, alta]} />);
    const vacia = await screen.findByText(SIN_EQUIPOS);
    expect(vacia.closest("[data-pantalla]")?.getAttribute("data-pantalla")).toBe("prestamos-equipos");
    expect(screen.queryByText("Sin prestar")).toBeNull();
    const menu = screen.getByRole("navigation", { name: "Pantallas" });
    expect(await within(menu).findByRole("button", { name: "Alta de equipos" })).toBeTruthy();
  });
});

describe("ver quién tiene cada equipo (HU-PRE-03)", () => {
  it("criterio 1: con «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20, lo ve prestado a «Ana Pérez» hasta el 20/11/2099", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    const fila = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(fila && within(fila).getByText("Prestado")).toBeTruthy();
    expect(fila && within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(fila && within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(fila && within(fila).queryByText("2099-11-20")).toBeNull();
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
  });

  it("criterio 3: ve «Proyector sala 2» como equipo sin prestar, sin persona ni fecha de devolución", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta(EQUIPOS)));
    render(<Equipos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    const fila = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    if (!fila) throw new Error("Falta la fila de «Proyector sala 2»");
    expect(within(fila).getByText("Sin prestar")).toBeTruthy();
    expect(within(fila).queryByText("Prestado")).toBeNull();
    expect(within(fila).queryByText("Ana Pérez")).toBeNull();
    expect(within(fila).queryByText("20/11/2099")).toBeNull();
    expect(within(fila).queryByText(/\d{2}\/\d{2}\/\d{4}/)).toBeNull();
    expect(within(fila).queryByRole("button", { name: "Devolver" })).toBeNull();
  });
});

/** Simula la API: cada GET /api/equipos da la siguiente lista (la última se repite) y cada POST, la respuesta dada. */
function simularApi(listas: unknown[][], alPrestar: () => Response) {
  let pedidas = 0;
  const fetch = vi.fn<typeof globalThis.fetch>((_url, init) => {
    if (init?.method === "POST") return Promise.resolve(alPrestar());
    const lista = listas[Math.min(pedidas, listas.length - 1)];
    pedidas += 1;
    return Promise.resolve(respuesta(lista));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function rellenarPrestamo(id: string | null, persona: string, devolucion: string) {
  const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
  if (id) {
    const selector = await waitFor(() => {
      const encontrado = formulario.querySelector<HTMLSelectElement>(`select[name="id"]`);
      expect(encontrado?.querySelector(`option[value="${id}"]`)).toBeTruthy();
      return encontrado;
    });
    if (selector) fireEvent.change(selector, { target: { value: id } });
  }
  fireEvent.change(within(formulario).getByLabelText("Persona"), { target: { value: persona } });
  fireEvent.change(within(formulario).getByLabelText("Fecha de devolución"), { target: { value: devolucion } });
  return formulario;
}

const LIBRE = { id: PORTATIL, nombre: "Portátil 07", prestado: false };
const DE_ANA = { id: PORTATIL, nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };

describe("apuntar un préstamo (HU-PRE-01)", () => {
  it("el formulario lleva la marca de prestamos.prestarEquipo y sus campos se llaman como en el contrato", async () => {
    simularApi([[LIBRE]], () => respuesta(DE_ANA, 201));
    render(<Equipos sesion={SESION} />);
    const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
    expect(formulario.getAttribute("data-operacion")).toBe("prestamos.prestarEquipo");
    expect(within(formulario).getByLabelText("Persona").getAttribute("name")).toBe("persona");
    expect(within(formulario).getByLabelText("Fecha de devolución").getAttribute("name")).toBe("devolucion");
    expect(within(formulario).getByLabelText("Fecha de devolución").getAttribute("type")).toBe("date");
    expect(formulario.querySelector('select[name="id"]')).toBeTruthy();
  });

  it("criterio 1: apunta el préstamo de «Portátil 07» a «Ana Pérez» hasta el 20/11/2099 y lo ve en la lista como prestado", async () => {
    const fetch = simularApi([[LIBRE], [DE_ANA]], () => respuesta(DE_ANA, 201));
    render(<Equipos sesion={SESION} />);
    const formulario = await rellenarPrestamo(PORTATIL, "Ana Pérez", "2099-11-20");
    fireEvent.submit(formulario);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await waitFor(() => {
      const fila = within(tabla).getByText("Portátil 07").closest("tr");
      expect(fila && within(fila).queryByText("Prestado")).toBeTruthy();
    });
    const fila = within(tabla).getByText("Portátil 07").closest("tr");
    expect(fila && within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(fila && within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(`/api/equipos/${PORTATIL}/prestamo`, {
      method: "POST",
      headers: { authorization: "Bearer token-de-it", "content-type": "application/json" },
      body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-11-20" }),
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("criterio 4: con la lista sin actualizar, ve «El equipo ya está prestado» y «Portátil 07» sigue prestado a «Ana Pérez»", async () => {
    const fetch = simularApi([[LIBRE], [DE_ANA]], () => respuesta({ error: "El equipo ya está prestado" }, 409));
    render(<Equipos sesion={SESION} />);
    const formulario = await rellenarPrestamo(PORTATIL, "Luis Gil", "2099-12-01");
    fireEvent.submit(formulario);
    expect((await screen.findByRole("alert")).textContent).toBe("El equipo ya está prestado");
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await waitFor(() => {
      const fila = within(tabla).getByText("Portátil 07").closest("tr");
      expect(fila && within(fila).queryByText("Ana Pérez")).toBeTruthy();
    });
    const fila = within(tabla).getByText("Portátil 07").closest("tr");
    expect(fila && within(fila).getByText("Prestado")).toBeTruthy();
    expect(fila && within(fila).queryByText("Luis Gil")).toBeNull();
    // Lo escrito se conserva para corregirlo.
    expect(within(formulario).getByLabelText<HTMLInputElement>("Persona").value).toBe("Luis Gil");
    expect(fetch.mock.calls.filter(([url]) => url === "/api/equipos")).toHaveLength(2);
  });

  it("deja enviar el formulario incompleto y enseña el mensaje de la API tal cual", async () => {
    const fetch = simularApi([[LIBRE]], () => respuesta({ error: "Faltan la persona o la fecha de devolución" }, 400));
    render(<Equipos sesion={SESION} />);
    const formulario = await rellenarPrestamo(PORTATIL, "", "");
    fireEvent.submit(formulario);
    expect((await screen.findByRole("alert")).textContent).toBe("Faltan la persona o la fecha de devolución");
    expect(fetch).toHaveBeenCalledWith(
      `/api/equipos/${PORTATIL}/prestamo`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ persona: "", devolucion: "" }) }),
    );
  });
});

describe("rechazar un préstamo con datos incorrectos (HU-PRE-04)", () => {
  const FALTAN = "Faltan la persona o la fecha de devolución";

  it("criterio 1: tras ver «Faltan la persona o la fecha de devolución», completa la persona y la fecha, confirma y ve «Portátil 07» prestado", async () => {
    // El primer préstamo, incompleto, falla; el segundo, completo, se apunta.
    let enviados = 0;
    const fetch = simularApi([[LIBRE], [LIBRE], [DE_ANA]], () =>
      enviados++ === 0 ? respuesta({ error: FALTAN }, 400) : respuesta(DE_ANA, 201),
    );
    render(<Equipos sesion={SESION} />);
    const formulario = await rellenarPrestamo(PORTATIL, "", "");
    fireEvent.submit(formulario);
    expect((await screen.findByRole("alert")).textContent).toBe(FALTAN);
    await waitFor(() => {
      expect(fetch.mock.calls.filter(([url]) => url === "/api/equipos")).toHaveLength(2);
    });
    await rellenarPrestamo(null, "Ana Pérez", "2099-11-20");
    fireEvent.submit(formulario);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await waitFor(() => {
      const fila = within(tabla).getByText("Portátil 07").closest("tr");
      expect(fila && within(fila).queryByText("Prestado")).toBeTruthy();
    });
    const fila = within(tabla).getByText("Portátil 07").closest("tr");
    expect(fila && within(fila).getByText("Ana Pérez")).toBeTruthy();
    expect(fila && within(fila).getByText("20/11/2099")).toBeTruthy();
    expect(fetch).toHaveBeenLastCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-it" } });
    expect(fetch).toHaveBeenCalledWith(`/api/equipos/${PORTATIL}/prestamo`, {
      method: "POST",
      headers: { authorization: "Bearer token-de-it", "content-type": "application/json" },
      body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-11-20" }),
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("criterio 2: con la fecha 20/11/2099 y la persona vacía, ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar", async () => {
    const fetch = simularApi([[LIBRE], [LIBRE]], () => respuesta({ error: FALTAN }, 400));
    render(<Equipos sesion={SESION} />);
    const formulario = await rellenarPrestamo(PORTATIL, "", "2099-11-20");
    fireEvent.submit(formulario);
    expect((await screen.findByRole("alert")).textContent).toBe(FALTAN);
    expect(fetch).toHaveBeenCalledWith(
      `/api/equipos/${PORTATIL}/prestamo`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ persona: "", devolucion: "2099-11-20" }) }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.filter(([url]) => url === "/api/equipos")).toHaveLength(2);
    });
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    const fila = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(fila && within(fila).getByText("Sin prestar")).toBeTruthy();
    expect(fila && within(fila).queryByText("Prestado")).toBeNull();
    // La fecha escrita se conserva para completar la persona.
    expect(within(formulario).getByLabelText<HTMLInputElement>("Fecha de devolución").value).toBe("2099-11-20");
  });
});

/** El botón «Devolver» de la fila de «Portátil 07», cuando ya ha llegado la lista. */
async function botonDevolver() {
  const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
  const fila = (await within(tabla).findByText("Portátil 07")).closest("tr");
  if (!fila) throw new Error("Falta la fila de «Portátil 07»");
  return within(fila).findByRole("button", { name: "Devolver" });
}

describe("apuntar una devolución (HU-PRE-02)", () => {
  it("el botón de la fila del equipo prestado lleva la marca de prestamos.devolverEquipo; el equipo sin prestar no lo tiene", async () => {
    simularApi([EQUIPOS], () => respuesta(LIBRE));
    render(<Equipos sesion={SESION} />);
    const boton = await botonDevolver();
    expect(boton.getAttribute("data-operacion")).toBe("prestamos.devolverEquipo");
    const tabla = screen.getByRole("grid", { name: "Equipos de la oficina" });
    const libre = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    expect(libre && within(libre).queryByRole("button", { name: "Devolver" })).toBeNull();
  });

  it("criterio 1: apunta la devolución de «Portátil 07» y lo ve sin prestar, sin persona ni fecha de devolución", async () => {
    const fetch = simularApi([[DE_ANA], [LIBRE]], () => respuesta(LIBRE));
    render(<Equipos sesion={SESION} />);
    fireEvent.click(await botonDevolver());
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await waitFor(() => {
      const fila = within(tabla).getByText("Portátil 07").closest("tr");
      expect(fila && within(fila).queryByText("Sin prestar")).toBeTruthy();
    });
    const fila = within(tabla).getByText("Portátil 07").closest("tr");
    expect(fila && within(fila).queryByText("Ana Pérez")).toBeNull();
    expect(fila && within(fila).queryByText("20/11/2099")).toBeNull();
    expect(fila && within(fila).queryByRole("button", { name: "Devolver" })).toBeNull();
    expect(fetch).toHaveBeenCalledWith(`/api/equipos/${PORTATIL}/devolucion`, {
      method: "POST",
      headers: { authorization: "Bearer token-de-it" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("criterio 5: con la lista sin actualizar, ve «El equipo no está prestado» y «Portátil 07» sigue sin prestar", async () => {
    const fetch = simularApi([[DE_ANA], [LIBRE]], () => respuesta({ error: "El equipo no está prestado" }, 409));
    render(<Equipos sesion={SESION} />);
    fireEvent.click(await botonDevolver());
    expect((await screen.findByRole("alert")).textContent).toBe("El equipo no está prestado");
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    await waitFor(() => {
      const fila = within(tabla).getByText("Portátil 07").closest("tr");
      expect(fila && within(fila).queryByText("Sin prestar")).toBeTruthy();
    });
    expect(fetch.mock.calls.filter(([url]) => url === "/api/equipos")).toHaveLength(2);
  });

  it("si el equipo ya no existe, enseña «No existe el equipo» tal cual", async () => {
    simularApi([[DE_ANA], []], () => respuesta({ error: "No existe el equipo" }, 404));
    render(<Equipos sesion={SESION} />);
    fireEvent.click(await botonDevolver());
    expect((await screen.findByRole("alert")).textContent).toBe("No existe el equipo");
  });
});

describe("entrar con la cuenta de Google (HU-ACC-01)", () => {
  it("al iniciar sesión con «it@example.com», ve la pantalla de los equipos de la oficina", async () => {
    vi.stubGlobal("fetch", (url: string) =>
      Promise.resolve(
        url === "/api/config" ? respuesta({ googleClientId: "cliente" })
          : url === "/api/yo" ? respuesta({ email: "it@example.com", nombre: "IT" })
            : respuesta(EQUIPOS),
      ),
    );
    const boton: BotonDeGoogle = (_elemento, _clientId, alEntrar) => {
      alEntrar("token-de-it");
      return Promise.resolve();
    };
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos de la oficina" });
    expect(await within(tabla).findByText("Proyector sala 2")).toBeTruthy();
    expect(tabla.closest("[data-pantalla]")?.getAttribute("data-pantalla")).toBe("prestamos-equipos");
    expect(screen.queryByText("Inicia sesión con Google.")).toBeNull();
  });

  it("sin sesión, ve la opción de iniciar sesión con Google y ningún equipo", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(respuesta({ googleClientId: "cliente" })));
    vi.stubGlobal("fetch", fetch);
    const boton = vi.fn<BotonDeGoogle>(() => Promise.resolve());
    render(<App botonDeGoogle={boton} pantallas={pantallas} />);
    expect(screen.getByText("Inicia sesión con Google.")).toBeTruthy();
    await waitFor(() => { expect(boton).toHaveBeenCalled(); });
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.queryByText(SIN_EQUIPOS)).toBeNull();
    expect(fetch).not.toHaveBeenCalledWith("/api/equipos", expect.anything());
  });
});
