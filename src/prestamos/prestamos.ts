// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero, solo su index.ts.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposDadosDeAlta } from "../equipos/index.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];

/** El préstamo en curso de un equipo, como lo guarda este contexto. Su id es el del equipo. */
export interface PrestamoActivo {
  equipo: string;
  persona: string;
  devolucion: string;
}

export const PRESTAMOS_ACTIVOS = "prestamos_activos";

/** El estado del equipo: libre, sin persona ni fecha, o prestado, con las del préstamo en curso. */
function estado(id: string, nombre: string, prestamo: PrestamoActivo | undefined): Equipo {
  if (!prestamo) return { id, nombre, prestado: false };
  return { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion };
}

/** Todos los equipos dados de alta con su préstamo en curso, si lo tienen, ordenados por nombre. */
export async function listarEquipos(almacen: Almacen): Promise<Equipo[]> {
  const [equipos, prestamos] = await Promise.all([listarEquiposDadosDeAlta(almacen), almacen.listar<PrestamoActivo>(PRESTAMOS_ACTIVOS)]);
  const porEquipo = new Map(prestamos.map((p) => [p.equipo, p]));
  return equipos
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((e) => estado(e.id, e.nombre, porEquipo.get(e.id)));
}
