// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposDadosDeAlta } from "../equipos/index.js";
import type { components } from "./api.gen.js";

/** Vista de equipo: el equipo de «Equipos» con su préstamo activo, si lo tiene. */
export type VistaDeEquipo = components["schemas"]["Equipo"];

/** El préstamo activo de un equipo, como se guarda: como mucho uno por equipo, con el id del equipo como id (ADR 0003). */
export interface PrestamoActivo {
  idEquipo: string;
  persona: string;
  devolucion: string;
}

/** Colecciones del contexto, con su id delante (lib/datos.ts). */
export const PRESTAMOS_ACTIVOS = "prestamos_activos";

/** Todos los equipos dados de alta con su estado de préstamo; los prestados, con la persona y la fecha de devolución. */
export async function listarEquipos(almacen: Almacen): Promise<VistaDeEquipo[]> {
  const [equipos, prestamos] = await Promise.all([
    listarEquiposDadosDeAlta(almacen),
    almacen.listar<PrestamoActivo>(PRESTAMOS_ACTIVOS),
  ]);
  const prestamoDe = new Map(prestamos.map((p) => [p.idEquipo, p]));
  return equipos
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((equipo): VistaDeEquipo => {
      const prestamo = prestamoDe.get(equipo.id);
      return prestamo
        ? { id: equipo.id, nombre: equipo.nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
        : { id: equipo.id, nombre: equipo.nombre, prestado: false };
    });
}
