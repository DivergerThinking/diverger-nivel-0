// Lógica interna del contexto «equipos»: los demás contextos no pueden importar este fichero, solo su index.ts.
import { createHash, randomUUID } from "node:crypto";
import type { Almacen } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type EquipoCreado = components["schemas"]["EquipoCreado"];

/** Un equipo de la oficina, como lo guarda este contexto. */
export interface Equipo {
  id: string;
  nombre: string;
}

/** La reserva de un nombre normalizado para el equipo que lo usa (ADR 0001). */
interface ReservaDeNombre {
  equipo: string;
}

export const EQUIPOS = "equipos_equipos";
export const NOMBRES = "equipos_nombres";

export const FALTA_EL_NOMBRE = "Falta el nombre del equipo";
export const NOMBRE_REPETIDO = "Ya hay un equipo con ese nombre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un alta rechazada, con el código y el mensaje que da la API. */
export class AltaRechazada extends Error {
  constructor(
    readonly status: 400 | 409,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "AltaRechazada";
  }
}

/** El nombre normalizado: en minúsculas y sin espacios al principio ni al final. */
export function normalizar(nombre: string): string {
  return nombre.trim().toLowerCase();
}

/** El id de la reserva de un nombre: el SHA-256 en hexadecimal del nombre normalizado. */
export function idDeReserva(nombre: string): string {
  return createHash("sha256").update(normalizar(nombre)).digest("hex");
}

/**
 * Da de alta un equipo. Rechaza el nombre que falta, no es un texto o está vacío (400) y el que ya usa otro equipo sin
 * distinguir mayúsculas ni espacios al principio o al final (409). La reserva del nombre y el equipo se guardan en una
 * transacción, así que dos altas a la vez con el mismo nombre no pasan las dos.
 */
export async function crearEquipo(almacen: Almacen, nombre: unknown): Promise<EquipoCreado> {
  if (typeof nombre !== "string" || nombre.trim() === "") throw new AltaRechazada(400, FALTA_EL_NOMBRE);
  const limpio = nombre.trim();
  const reserva = idDeReserva(limpio);
  return almacen.transaccion(async (tx) => {
    if (await tx.obtener<ReservaDeNombre>(NOMBRES, reserva)) throw new AltaRechazada(409, NOMBRE_REPETIDO);
    const equipo: Equipo = { id: randomUUID(), nombre: limpio };
    tx.guardar(NOMBRES, reserva, { equipo: equipo.id } satisfies ReservaDeNombre);
    tx.guardar(EQUIPOS, equipo.id, equipo);
    return { id: equipo.id, nombre: equipo.nombre, prestado: false };
  });
}

/** Todos los equipos dados de alta, en cualquier orden. */
export async function listarEquipos(almacen: Almacen): Promise<Equipo[]> {
  const equipos = await almacen.listar<Equipo>(EQUIPOS);
  return equipos.map(({ id, nombre }) => ({ id, nombre }));
}

/** El equipo con ese id, o undefined si no existe. Un id sin forma de UUID no llega a la base. */
export async function obtenerEquipo(almacen: Almacen, id: string): Promise<Equipo | undefined> {
  if (!UUID.test(id)) return undefined;
  const equipo = await almacen.obtener<Equipo>(EQUIPOS, id);
  return equipo ? { id: equipo.id, nombre: equipo.nombre } : undefined;
}
