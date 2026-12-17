// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as equiposDeLaOficina } from "../equipos/index.js";
import type { components } from "./api.gen.js";

/** Un equipo con su estado, como lo da GET /api/equipos: los prestados llevan también la persona y la devolución. */
export type EstadoEquipo = components["schemas"]["Equipo"];

/** Un documento por equipo prestado; su id es el del equipo. */
export const PRESTAMOS = "prestamos_activos";

/** El préstamo activo de un equipo. Existe mientras el equipo no se devuelve. */
export interface PrestamoActivo {
  equipo: string;
  persona: string;
  devolucion: string;
}

/** Todos los equipos de la oficina con su estado, ordenados por nombre: junta los equipos con los préstamos activos. */
export async function listarEquipos(almacen: Almacen): Promise<EstadoEquipo[]> {
  const [equipos, prestamos] = await Promise.all([equiposDeLaOficina(almacen), almacen.listar<PrestamoActivo>(PRESTAMOS)]);
  const porEquipo = new Map(prestamos.map((p) => [p.equipo, p]));
  return equipos.map(({ id, nombre }): EstadoEquipo => {
    const prestamo = porEquipo.get(id);
    return prestamo
      ? { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
      : { id, nombre, prestado: false };
  });
}
