// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero, solo index.ts.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposGuardados } from "../equipos/index.js";
import type { components } from "./api.gen.js";

export type EquipoConEstado = components["schemas"]["EquipoConEstado"];

/** Un préstamo activo: uno por equipo, con el id del equipo como id del documento (ADR 0002). */
export interface Prestamo {
  id: string;
  persona: string;
  devolucion: string;
}

/** La colección del contexto, escrita solo por él. */
export const COLECCION = "prestamos";

/**
 * Los equipos dados de alta, ordenados por nombre, con su estado: los prestados llevan la persona y la fecha de
 * devolución; los libres, solo prestado false.
 */
export async function listarEquipos(almacen: Almacen): Promise<EquipoConEstado[]> {
  const [equipos, prestamos] = await Promise.all([listarEquiposGuardados(almacen), almacen.listar<Prestamo>(COLECCION)]);
  const porEquipo = new Map(prestamos.map((p) => [p.id, p]));
  return equipos.map(({ id, nombre }) => {
    const prestamo = porEquipo.get(id);
    return prestamo
      ? { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
      : { id, nombre, prestado: false };
  });
}
