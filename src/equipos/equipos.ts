// Lógica interna del contexto: los demás contextos no pueden importar este fichero.
import { createHash, randomUUID } from "node:crypto";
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

/** Colección de los nombres en uso: un documento por nombre, con el nombre normalizado en su clave. */
export const COLECCION_NOMBRES = "equipos_nombres";

/** Ya hay un equipo con ese nombre, sin contar mayúsculas ni espacios en los extremos. */
export class NombreRepetido extends Error {
  constructor() {
    super("Ya hay un equipo con ese nombre");
    this.name = "NombreRepetido";
  }
}

/** Clave de un nombre: sin espacios en los extremos y sin mayúsculas, y apta como id de documento. */
function claveDeNombre(nombre: string): string {
  return createHash("sha256").update(nombre.trim().toLowerCase()).digest("hex");
}

/**
 * Da de alta un equipo no prestado con ese nombre. Sin nombre lanza NombreFaltante y con un nombre que ya
 * existe lanza NombreRepetido; en los dos casos no guarda nada. La comprobación y el alta van en una
 * transacción para que dos altas a la vez con el mismo nombre no pasen las dos.
 */
export async function crearEquipo(almacen: Pick<Almacen, "transaccion">, nombre: unknown): Promise<Equipo> {
  if (typeof nombre !== "string" || nombre.trim() === "") throw new NombreFaltante();
  const equipo: Equipo = { id: randomUUID(), nombre: nombre.trim(), prestado: false };
  const clave = claveDeNombre(nombre);
  await almacen.transaccion(async (tx) => {
    if (await tx.obtener(COLECCION_NOMBRES, clave)) throw new NombreRepetido();
    tx.guardar(COLECCION_NOMBRES, clave, { equipo: equipo.id });
    tx.guardar(COLECCION_EQUIPOS, equipo.id, equipo);
  });
  return equipo;
}

/** Los equipos de la oficina, por nombre; los prestados llevan también persona y devolución. */
export async function listarEquipos(almacen: Pick<Almacen, "listar">): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(COLECCION_EQUIPOS);
  return equipos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
