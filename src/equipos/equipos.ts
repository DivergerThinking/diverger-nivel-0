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

/** La fecha de devolución no es un texto AAAA-MM-DD de un día que existe. */
export class FechaInvalida extends Error {
  constructor() {
    super("La fecha de devolución no es válida");
    this.name = "FechaInvalida";
  }
}

/** Un texto AAAA-MM-DD es válido si el día existe en el calendario; una fecha pasada también lo es. */
export function esFechaReal(texto: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) return false;
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const fecha = new Date(0);
  fecha.setUTCFullYear(anio, mes - 1, dia);
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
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
 * PrestamoIncompleto, con una fecha que no existe o no es AAAA-MM-DD FechaInvalida, con un id que no existe EquipoInexistente y con un equipo ya prestado EquipoYaPrestado; en los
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
  if (!esFechaReal(devolucion.trim())) throw new FechaInvalida();
  return almacen.transaccion(async (tx) => {
    const equipo = await tx.obtener<Equipo>(COLECCION_EQUIPOS, id);
    if (!equipo) throw new EquipoInexistente();
    if (equipo.prestado) throw new EquipoYaPrestado();
    const prestado: Equipo = { ...equipo, prestado: true, persona: persona.trim(), devolucion: devolucion.trim() };
    tx.guardar(COLECCION_EQUIPOS, id, prestado);
    return prestado;
  });
}

/** El equipo no tiene ningún préstamo apuntado. */
export class EquipoNoPrestado extends Error {
  constructor() {
    super("El equipo no está prestado");
    this.name = "EquipoNoPrestado";
  }
}

/**
 * Apunta la devolución de un equipo: pasa a no prestado, sin persona ni fecha de devolución. Con un id que no
 * existe lanza EquipoInexistente y con un equipo que no está prestado EquipoNoPrestado; en los dos casos no guarda
 * nada. La lectura y la escritura van en una transacción para que dos devoluciones a la vez no pasen las dos.
 */
export async function devolverEquipo(almacen: Pick<Almacen, "transaccion">, id: string): Promise<Equipo> {
  return almacen.transaccion(async (tx) => {
    const equipo = await tx.obtener<Equipo>(COLECCION_EQUIPOS, id);
    if (!equipo) throw new EquipoInexistente();
    if (!equipo.prestado) throw new EquipoNoPrestado();
    const devuelto: Equipo = { id: equipo.id, nombre: equipo.nombre, prestado: false };
    tx.guardar(COLECCION_EQUIPOS, id, devuelto);
    return devuelto;
  });
}

/** Los equipos de la oficina, por nombre; los prestados llevan también persona y devolución. */
export async function listarEquipos(almacen: Pick<Almacen, "listar">): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(COLECCION_EQUIPOS);
  return equipos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
