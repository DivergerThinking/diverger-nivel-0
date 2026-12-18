// Lógica interna del contexto «equipos»: los demás contextos no pueden importar este fichero, solo index.ts.
import type { Almacen, Lectura } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];

/** Lo que se guarda de cada equipo; si está prestado lo sabe el contexto «prestamos». */
export interface EquipoGuardado {
  id: string;
  nombre: string;
}

/** La colección del contexto, escrita solo por él. */
export const COLECCION = "equipos";

export const FALTA_EL_NOMBRE = "Falta el nombre del equipo";
export const NOMBRE_REPETIDO = "Ya hay un equipo con ese nombre";

/** El nombre sin espacios en los extremos y en minúsculas: es el id del equipo (ADR 0003). */
export function normalizarNombre(nombre: string): string {
  return nombre.trim().toLowerCase();
}

export type ResultadoAlta =
  | { ok: true; equipo: Equipo }
  | { ok: false; status: 400 | 409; error: string };

/**
 * Da de alta un equipo con el nombre tal como lo escribió IT, sin los espacios de los extremos. El equipo se crea
 * solo si no hay otro con el mismo nombre normalizado, dentro de una transacción: dos altas a la vez del mismo
 * nombre no pueden pasar las dos.
 */
export async function crearEquipo(almacen: Almacen, cuerpo: unknown): Promise<ResultadoAlta> {
  const nombre = nombreDelCuerpo(cuerpo);
  if (!nombre) return { ok: false, status: 400, error: FALTA_EL_NOMBRE };
  const id = normalizarNombre(nombre);
  return almacen.transaccion<ResultadoAlta>(async (tx) => {
    if (await tx.obtener<EquipoGuardado>(COLECCION, id)) return { ok: false, status: 409, error: NOMBRE_REPETIDO };
    const guardado: EquipoGuardado = { id, nombre };
    tx.guardar(COLECCION, id, guardado);
    return { ok: true, equipo: { ...guardado, prestado: false } };
  });
}

function nombreDelCuerpo(cuerpo: unknown): string {
  if (!cuerpo || typeof cuerpo !== "object") return "";
  const nombre = (cuerpo as { nombre?: unknown }).nombre;
  return typeof nombre === "string" ? nombre.trim() : "";
}

/** Todos los equipos dados de alta, ordenados por nombre. */
export async function listarEquipos(almacen: Almacen): Promise<EquipoGuardado[]> {
  const equipos = await almacen.listar<EquipoGuardado>(COLECCION);
  return equipos
    .map(({ id, nombre }) => ({ id, nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** El equipo con ese id, o undefined si no existe. Admite una transacción del contexto que lo pide. */
export async function obtenerEquipo(lectura: Lectura, id: string): Promise<EquipoGuardado | undefined> {
  const equipo = await lectura.obtener<EquipoGuardado>(COLECCION, id);
  return equipo ? { id: equipo.id, nombre: equipo.nombre } : undefined;
}
