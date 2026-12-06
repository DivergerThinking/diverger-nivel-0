// Lógica interna del contexto «equipos»: los demás contextos no pueden importar este fichero.
import { randomUUID } from "node:crypto";
import type { Lectura, Almacen } from "../../lib/datos.js";
import type { components } from "./api.gen.js";

export type EquipoCreado = components["schemas"]["EquipoCreado"];

/** Un equipo como se guarda: su nombre tal cual y el normalizado, que no se repite. */
export interface Equipo {
  id: string;
  nombre: string;
  nombreNormalizado: string;
}

/** Colecciones del contexto, con su id delante (lib/datos.ts). */
export const EQUIPOS = "equipos";
/** Reserva de cada nombre normalizado, creada en la misma transacción que el equipo (ADR 0002). */
export const NOMBRES = "equipos_nombres";

export const FALTA_EL_NOMBRE = "Falta el nombre del equipo";
export const NOMBRE_REPETIDO = "Ya hay un equipo con ese nombre";

/** Un error del alta con el código HTTP que le corresponde. */
export class ErrorDeEquipos extends Error {
  constructor(
    readonly status: 400 | 409,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorDeEquipos";
  }
}

/** Dos nombres son el mismo si solo se diferencian en mayúsculas o en espacios al principio o al final. */
export function normalizarNombre(nombre: string): string {
  return nombre.trim().toLowerCase();
}

function nombreDe(entrada: unknown): string {
  if (typeof entrada !== "object" || entrada === null) return "";
  const nombre = (entrada as { nombre?: unknown }).nombre;
  return typeof nombre === "string" ? nombre.trim() : "";
}

/** Da de alta un equipo; lanza ErrorDeEquipos si falta el nombre o ya hay otro con el mismo nombre normalizado. */
export async function crearEquipo(almacen: Almacen, entrada: unknown): Promise<EquipoCreado> {
  const nombre = nombreDe(entrada);
  if (!nombre) throw new ErrorDeEquipos(400, FALTA_EL_NOMBRE);
  const nombreNormalizado = normalizarNombre(nombre);
  const equipo: Equipo = { id: randomUUID(), nombre, nombreNormalizado };
  await almacen.transaccion(async (tx) => {
    if (await tx.obtener(NOMBRES, nombreNormalizado)) throw new ErrorDeEquipos(409, NOMBRE_REPETIDO);
    tx.guardar(NOMBRES, nombreNormalizado, { idEquipo: equipo.id });
    tx.guardar(EQUIPOS, equipo.id, equipo);
  });
  return { id: equipo.id, nombre: equipo.nombre, prestado: false };
}

/** El equipo con ese id, o undefined si no existe. Sirve dentro y fuera de una transacción. */
export function obtenerEquipo(lectura: Lectura, id: string): Promise<Equipo | undefined> {
  return lectura.obtener<Equipo>(EQUIPOS, id);
}

/** Todos los equipos dados de alta, en cualquier orden. */
export function listarEquipos(almacen: Almacen): Promise<Equipo[]> {
  return almacen.listar<Equipo>(EQUIPOS);
}
