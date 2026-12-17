// Lógica interna del contexto «equipos»: los demás contextos no pueden importar este fichero.
import { createHash, randomUUID } from "node:crypto";
import type { Almacen } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type EquipoCreado = components["schemas"]["EquipoCreado"];

/** Un equipo de la oficina, como lo dan listarEquipos y obtenerEquipo a otros contextos. */
export interface Equipo {
  id: string;
  nombre: string;
}

/** Un documento por equipo; su id es el del equipo. */
export const EQUIPOS = "equipos_equipos";
/** Un documento por nombre en uso (la reserva del nombre); su id es el SHA-256 del nombre normalizado (ADR 0001). */
export const NOMBRES = "equipos_nombres";

export const FALTA_EL_NOMBRE = "Falta el nombre del equipo";
export const NOMBRE_REPETIDO = "Ya hay un equipo con ese nombre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultadoAlta =
  | { ok: true; equipo: EquipoCreado }
  | { ok: false; status: 400 | 409; error: string };

interface ReservaDeNombre {
  equipo: string;
}

/** El nombre del cuerpo sin espacios al principio ni al final, o null si falta, no es un texto o queda vacío. */
function nombreDe(cuerpo: unknown): string | null {
  if (typeof cuerpo !== "object" || cuerpo === null) return null;
  const nombre = (cuerpo as { nombre?: unknown }).nombre;
  if (typeof nombre !== "string") return null;
  const limpio = nombre.trim();
  return limpio === "" ? null : limpio;
}

/** El id de la reserva de un nombre: el SHA-256 en hexadecimal del nombre en minúsculas y sin espacios en los bordes. */
export function claveDeNombre(nombre: string): string {
  return createHash("sha256").update(nombre.trim().toLowerCase()).digest("hex");
}

/**
 * Da de alta un equipo. En una transacción lee la reserva del nombre y, si no existe, guarda la reserva y el equipo:
 * dos altas a la vez con el mismo nombre no pueden guardar las dos.
 */
export async function crearEquipo(almacen: Almacen, cuerpo: unknown, nuevoId: () => string = randomUUID): Promise<ResultadoAlta> {
  const nombre = nombreDe(cuerpo);
  if (nombre === null) return { ok: false, status: 400, error: FALTA_EL_NOMBRE };
  const clave = claveDeNombre(nombre);
  return almacen.transaccion<ResultadoAlta>(async (tx) => {
    if (await tx.obtener<ReservaDeNombre>(NOMBRES, clave)) return { ok: false, status: 409, error: NOMBRE_REPETIDO };
    const id = nuevoId();
    tx.guardar(NOMBRES, clave, { equipo: id } satisfies ReservaDeNombre);
    tx.guardar(EQUIPOS, id, { id, nombre } satisfies Equipo);
    return { ok: true, equipo: { id, nombre, prestado: false } };
  });
}

/** Todos los equipos dados de alta, ordenados por nombre. */
export async function listarEquipos(almacen: Almacen): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(EQUIPOS);
  return equipos.map(({ id, nombre }) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/** El equipo con ese id, o undefined si no existe. Un id sin forma de UUID no llega a consultar la base. */
export async function obtenerEquipo(almacen: Almacen, id: string): Promise<Equipo | undefined> {
  if (!UUID.test(id)) return undefined;
  const equipo = await almacen.obtener<Equipo>(EQUIPOS, id);
  return equipo ? { id: equipo.id, nombre: equipo.nombre } : undefined;
}
