// Lógica interna del contexto: los demás contextos no pueden importar este fichero.
import { randomUUID } from "node:crypto";
import type { Almacen } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];

/** Colección del contexto: un documento por equipo. */
export const COLECCION_EQUIPOS = "equipos_equipos";

/** Un nombre que no es un texto, o que solo tiene espacios, es un nombre que falta. */
export class NombreFaltante extends Error {
  constructor() {
    super("Falta el nombre del equipo");
    this.name = "NombreFaltante";
  }
}

/** Da de alta un equipo no prestado con ese nombre; sin nombre lanza NombreFaltante y no guarda nada. */
export async function crearEquipo(almacen: Pick<Almacen, "guardar">, nombre: unknown): Promise<Equipo> {
  if (typeof nombre !== "string" || nombre.trim() === "") throw new NombreFaltante();
  const equipo: Equipo = { id: randomUUID(), nombre: nombre.trim(), prestado: false };
  await almacen.guardar(COLECCION_EQUIPOS, equipo.id, equipo);
  return equipo;
}

/** Los equipos de la oficina, por nombre; los prestados llevan también persona y devolución. */
export async function listarEquipos(almacen: Pick<Almacen, "listar">): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(COLECCION_EQUIPOS);
  return equipos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
