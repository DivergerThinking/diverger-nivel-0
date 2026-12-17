// Lógica interna del contexto «equipos»: los demás contextos solo usan lo que reexporta index.ts.
import { createHash, randomUUID } from "node:crypto";
import type { Almacen, Lectura } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];
/** Lo que se guarda de cada equipo y lo que reciben los demás contextos: su id y su nombre. */
export interface EquipoGuardado {
  id: string;
  nombre: string;
}

export const EQUIPOS = "equipos_equipos";
export const NOMBRES = "equipos_nombres";

export const FALTA_NOMBRE = "Falta el nombre del equipo";
export const NOMBRE_REPETIDO = "Ya hay un equipo con ese nombre";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un error del alta con el código y el mensaje que da la API. */
export class ErrorDeEquipos extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorDeEquipos";
  }
}

/** El nombre normalizado: sin espacios al principio ni al final y en minúsculas. */
export function normalizarNombre(nombre: string): string {
  return nombre.normalize("NFC").trim().toLowerCase();
}

/** El id de la reserva de un nombre: el SHA-256 en hexadecimal de su nombre normalizado. */
function idDeReserva(nombre: string): string {
  return createHash("sha256").update(normalizarNombre(nombre)).digest("hex");
}

function nombreDelCuerpo(cuerpo: unknown): string {
  const nombre = cuerpo && typeof cuerpo === "object" ? (cuerpo as { nombre?: unknown }).nombre : undefined;
  if (typeof nombre !== "string" || nombre.trim() === "") throw new ErrorDeEquipos(400, FALTA_NOMBRE);
  return nombre.normalize("NFC").trim();
}

/**
 * Da de alta un equipo con el nombre del cuerpo. Lee la reserva del nombre y guarda la reserva y el equipo en una sola
 * transacción, así que dos altas a la vez con el mismo nombre no crean dos equipos (ADR 0001).
 */
export async function crearEquipo(almacen: Almacen, cuerpo: unknown): Promise<Equipo> {
  const nombre = nombreDelCuerpo(cuerpo);
  const reserva = idDeReserva(nombre);
  const equipo: EquipoGuardado = { id: randomUUID(), nombre };
  await almacen.transaccion(async (tx) => {
    if (await tx.obtener(NOMBRES, reserva)) throw new ErrorDeEquipos(409, NOMBRE_REPETIDO);
    tx.guardar(NOMBRES, reserva, { equipo: equipo.id });
    tx.guardar(EQUIPOS, equipo.id, equipo);
  });
  return { ...equipo, prestado: false };
}

/** Todos los equipos dados de alta, con su id y su nombre. */
export async function listarEquipos(almacen: Almacen): Promise<EquipoGuardado[]> {
  const equipos = await almacen.listar<EquipoGuardado>(EQUIPOS);
  return equipos.map(({ id, nombre }) => ({ id, nombre }));
}

/** El equipo con ese id, o undefined si no existe. Un id sin forma de UUID no llega a la base. */
export async function obtenerEquipo(almacen: Lectura, id: string): Promise<EquipoGuardado | undefined> {
  if (!UUID.test(id)) return undefined;
  const equipo = await almacen.obtener<EquipoGuardado>(EQUIPOS, id);
  return equipo && { id: equipo.id, nombre: equipo.nombre };
}
