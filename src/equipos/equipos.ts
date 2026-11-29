// Lógica interna del contexto: los demás contextos no pueden importar este fichero.
import type { Almacen } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];

/** Colección del contexto: un documento por equipo. */
export const COLECCION_EQUIPOS = "equipos_equipos";

/** Los equipos de la oficina, por nombre; los prestados llevan también persona y devolución. */
export async function listarEquipos(almacen: Pick<Almacen, "listar">): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(COLECCION_EQUIPOS);
  return equipos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
