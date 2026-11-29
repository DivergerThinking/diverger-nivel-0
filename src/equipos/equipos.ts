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

/** Falta la persona o la fecha de devolución del préstamo, o no son texto. */
export class PrestamoIncompleto extends Error {
  constructor() {
    super("Faltan la persona o la fecha de devolución");
    this.name = "PrestamoIncompleto";
  }
}

/** No hay ningún equipo con ese id. */
export class EquipoInexistente extends Error {
  constructor() {
    super("No existe el equipo");
    this.name = "EquipoInexistente";
  }
}

/** El equipo ya tiene un préstamo apuntado. */
export class EquipoYaPrestado extends Error {
  constructor() {
    super("El equipo ya está prestado");
    this.name = "EquipoYaPrestado";
  }
}

/**
 * Apunta el préstamo de un equipo a una persona hasta la fecha de devolución. Sin persona o sin fecha lanza
 * PrestamoIncompleto, con un id que no existe EquipoInexistente y con un equipo ya prestado EquipoYaPrestado; en los
 * tres casos no guarda nada. La lectura y la escritura van en una transacción para que dos préstamos a la vez del
 * mismo equipo no pasen los dos.
 */
export async function prestarEquipo(
  almacen: Pick<Almacen, "transaccion">,
  id: string,
  persona: unknown,
  devolucion: unknown,
): Promise<Equipo> {
  if (typeof persona !== "string" || persona.trim() === "" || typeof devolucion !== "string" || devolucion.trim() === "") {
    throw new PrestamoIncompleto();
  }
  return almacen.transaccion(async (tx) => {
    const equipo = await tx.obtener<Equipo>(COLECCION_EQUIPOS, id);
    if (!equipo) throw new EquipoInexistente();
    if (equipo.prestado) throw new EquipoYaPrestado();
    const prestado: Equipo = { ...equipo, prestado: true, persona: persona.trim(), devolucion: devolucion.trim() };
    tx.guardar(COLECCION_EQUIPOS, id, prestado);
    return prestado;
  });
}

/** Los equipos de la oficina, por nombre; los prestados llevan también persona y devolución. */
export async function listarEquipos(almacen: Pick<Almacen, "listar">): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(COLECCION_EQUIPOS);
  return equipos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
