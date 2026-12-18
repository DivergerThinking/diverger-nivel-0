import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Sesion } from "../pantallas.js";
import { EquiposYPrestamos } from "./EquiposYPrestamos.js";
import { pantallas } from "./index.js";

const SESION: Sesion = { token: "token-de-ana", persona: { email: "ana@example.com", nombre: "Ana" } };

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

const EQUIPOS = [
  { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" },
  { id: "proyector sala 2", nombre: "Proyector sala 2", prestado: false },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("pantalla Equipos y préstamos", () => {
  it("está en la lista de pantallas del contexto, para cualquiera con sesión", () => {
    expect(pantallas.map((p) => ({ id: p.id, visible: p.visible }))).toEqual([{ id: "prestamos-equipos", visible: undefined }]);
  });

  it("enseña la cuenta con la que se ha entrado", () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<EquiposYPrestamos sesion={SESION} />);
    expect(screen.getByText("Has entrado como ana@example.com.")).toBeTruthy();
  });

  it("pide los equipos con el token de la sesión y los enseña con su estado", async () => {
    const fetch = vi.fn(() => Promise.resolve(respuesta(EQUIPOS)));
    vi.stubGlobal("fetch", fetch);
    render(<EquiposYPrestamos sesion={SESION} />);
    const tabla = await screen.findByRole("grid", { name: "Equipos" });
    expect(tabla.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
    const prestado = (await within(tabla).findByText("Portátil 07")).closest("tr");
    expect(prestado?.textContent).toContain("Prestado");
    expect(prestado?.textContent).toContain("Ana Pérez");
    expect(prestado?.textContent).toContain("2099-11-20");
    const libre = (await within(tabla).findByText("Proyector sala 2")).closest("tr");
    expect(libre?.textContent).toContain("Libre");
    expect(fetch).toHaveBeenCalledWith("/api/equipos", { method: "GET", headers: { authorization: "Bearer token-de-ana" } });
  });

  it("sin equipos, enseña la lista vacía con la marca de su operación", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta([])));
    render(<EquiposYPrestamos sesion={SESION} />);
    const vacia = await screen.findByText("No hay equipos dados de alta.");
    expect(vacia.getAttribute("data-operacion")).toBe("prestamos.listarEquipos");
  });

  describe("prestar un equipo", () => {
    const LIBRE = [{ id: "portátil 07", nombre: "Portátil 07", prestado: false }];
    const PRESTADO = { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };

    /** La lista con el portátil libre y, al prestarlo, la respuesta que se le pase. */
    function conApi(alPrestar: Response) {
      const fetch = vi.fn((ruta: string, init: { method: string }) =>
        Promise.resolve(init.method === "POST" && ruta.endsWith("/prestamo") ? alPrestar : respuesta(LIBRE)),
      );
      vi.stubGlobal("fetch", fetch);
      return fetch;
    }

    async function apuntar(persona: string, devolucion: string) {
      const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
      fireEvent.change(screen.getByLabelText("Persona"), { target: { value: persona } });
      fireEvent.change(screen.getByLabelText("Fecha de devolución"), { target: { value: devolucion } });
      fireEvent.submit(formulario);
    }

    it("lleva las marcas del contrato de pantallas y elige ya el equipo libre", async () => {
      conApi(respuesta(PRESTADO, 201));
      render(<EquiposYPrestamos sesion={SESION} />);
      const formulario = await screen.findByRole("form", { name: "Prestar un equipo" });
      expect(formulario.getAttribute("data-operacion")).toBe("prestamos.prestarEquipo");
      expect(screen.getByLabelText("Persona").getAttribute("name")).toBe("persona");
      expect(screen.getByLabelText("Fecha de devolución").getAttribute("name")).toBe("devolucion");
      expect(document.querySelector<HTMLSelectElement>('select[name="id"]')?.value).toBe("portátil 07");
    });

    it("presta el equipo con el token de la sesión y lo enseña prestado a la persona hasta la fecha", async () => {
      const fetch = conApi(respuesta(PRESTADO, 201));
      render(<EquiposYPrestamos sesion={SESION} />);
      await apuntar("Ana Pérez", "2099-11-20");
      expect((await screen.findByRole("status")).textContent).toBe("«Portátil 07» prestado a Ana Pérez hasta el 2099-11-20.");
      expect(fetch).toHaveBeenCalledWith("/api/equipos/port%C3%A1til%2007/prestamo", {
        method: "POST",
        headers: { authorization: "Bearer token-de-ana", "content-type": "application/json" },
        body: JSON.stringify({ persona: "Ana Pérez", devolucion: "2099-11-20" }),
      });
      const fila = (await within(screen.getByRole("grid", { name: "Equipos" })).findByText("Prestado")).closest("tr");
      expect(fila?.textContent).toContain("Ana Pérez");
      expect(fila?.textContent).toContain("2099-11-20");
      expect(screen.queryByRole("form", { name: "Prestar un equipo" })).toBeNull();
    });

    it("enseña «La fecha de devolución no es válida» si la API rechaza la fecha", async () => {
      conApi(respuesta({ error: "La fecha de devolución no es válida" }, 400));
      render(<EquiposYPrestamos sesion={SESION} />);
      await apuntar("Ana Pérez", "2099-11-20");
      expect((await screen.findByRole("alert")).textContent).toBe("La fecha de devolución no es válida");
    });

    it("enseña «Faltan la persona o la fecha de devolución» si falta la persona", async () => {
      conApi(respuesta({ error: "Faltan la persona o la fecha de devolución" }, 400));
      render(<EquiposYPrestamos sesion={SESION} />);
      await apuntar("", "2099-11-20");
      expect((await screen.findByRole("alert")).textContent).toBe("Faltan la persona o la fecha de devolución");
    });

    it("enseña «El equipo ya está prestado» si otro lo ha prestado antes", async () => {
      conApi(respuesta({ error: "El equipo ya está prestado" }, 409));
      render(<EquiposYPrestamos sesion={SESION} />);
      await apuntar("Luis Gómez", "2099-12-01");
      expect((await screen.findByRole("alert")).textContent).toBe("El equipo ya está prestado");
    });

    it("enseña «No existe el equipo» si el equipo ya no existe", async () => {
      conApi(respuesta({ error: "No existe el equipo" }, 404));
      render(<EquiposYPrestamos sesion={SESION} />);
      await apuntar("Ana Pérez", "2099-11-20");
      expect((await screen.findByRole("alert")).textContent).toBe("No existe el equipo");
    });

    it("sin equipos libres, no enseña el formulario", async () => {
      vi.stubGlobal("fetch", () => Promise.resolve(respuesta([PRESTADO])));
      render(<EquiposYPrestamos sesion={SESION} />);
      await within(await screen.findByRole("grid", { name: "Equipos" })).findByText("Portátil 07");
      expect(screen.queryByRole("form", { name: "Prestar un equipo" })).toBeNull();
    });
  });

  describe("apuntar una devolución", () => {
    const PRESTADO = { id: "portátil 07", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-11-20" };
    const DEVUELTO = { id: "portátil 07", nombre: "Portátil 07", prestado: false };

    /** La lista con el portátil prestado y, al devolverlo, la respuesta que se le pase. */
    function conApi(alDevolver: Response) {
      const fetch = vi.fn((ruta: string, init: { method: string }) =>
        Promise.resolve(init.method === "POST" && ruta.endsWith("/devolucion") ? alDevolver : respuesta([PRESTADO])),
      );
      vi.stubGlobal("fetch", fetch);
      return fetch;
    }

    async function devolver() {
      fireEvent.submit(await screen.findByRole("form", { name: "Apuntar una devolución" }));
    }

    it("lleva las marcas del contrato de pantallas y elige ya el equipo prestado", async () => {
      conApi(respuesta(DEVUELTO));
      render(<EquiposYPrestamos sesion={SESION} />);
      const formulario = await screen.findByRole("form", { name: "Apuntar una devolución" });
      expect(formulario.getAttribute("data-operacion")).toBe("prestamos.devolverEquipo");
      expect(formulario.querySelector<HTMLSelectElement>('select[name="id"]')?.value).toBe("portátil 07");
    });

    it("apunta la devolución con el token de la sesión y enseña el equipo libre", async () => {
      const fetch = conApi(respuesta(DEVUELTO));
      render(<EquiposYPrestamos sesion={SESION} />);
      await devolver();
      expect((await screen.findByRole("status")).textContent).toBe("«Portátil 07» devuelto: ya está libre.");
      expect(fetch).toHaveBeenCalledWith("/api/equipos/port%C3%A1til%2007/devolucion", {
        method: "POST",
        headers: { authorization: "Bearer token-de-ana" },
      });
      const fila = (await within(screen.getByRole("grid", { name: "Equipos" })).findByText("Libre")).closest("tr");
      expect(fila?.textContent).toContain("Portátil 07");
      expect(fila?.textContent).not.toContain("Ana Pérez");
      expect(screen.queryByRole("form", { name: "Apuntar una devolución" })).toBeNull();
      expect(await screen.findByRole("form", { name: "Prestar un equipo" })).toBeTruthy();
    });

    it("enseña «El equipo no está prestado» si la API dice que ya está libre", async () => {
      conApi(respuesta({ error: "El equipo no está prestado" }, 409));
      render(<EquiposYPrestamos sesion={SESION} />);
      await devolver();
      expect((await screen.findByRole("alert")).textContent).toBe("El equipo no está prestado");
    });

    it("enseña «No existe el equipo» si el equipo ya no existe", async () => {
      conApi(respuesta({ error: "No existe el equipo" }, 404));
      render(<EquiposYPrestamos sesion={SESION} />);
      await devolver();
      expect((await screen.findByRole("alert")).textContent).toBe("No existe el equipo");
    });

    it("sin equipos prestados, no enseña el formulario de devolución", async () => {
      vi.stubGlobal("fetch", () => Promise.resolve(respuesta([DEVUELTO])));
      render(<EquiposYPrestamos sesion={SESION} />);
      await within(await screen.findByRole("grid", { name: "Equipos" })).findByText("Portátil 07");
      expect(screen.queryByRole("form", { name: "Apuntar una devolución" })).toBeNull();
    });
  });

  it("enseña «Inicia sesión con Google.» si la API rechaza la sesión", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(respuesta({ error: "Inicia sesión con Google." }, 401)));
    render(<EquiposYPrestamos sesion={SESION} />);
    expect((await screen.findByRole("alert")).textContent).toBe("Inicia sesión con Google.");
  });
});
