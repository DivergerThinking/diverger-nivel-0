// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero, solo su index.ts.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposDadosDeAlta, obtenerEquipo } from "../equipos/index.js";
import type { components } from "./api.gen.js";

export type Equipo = components["schemas"]["Equipo"];
export type EquipoPrestado = components["schemas"]["EquipoPrestado"];
export type EquipoLibre = components["schemas"]["EquipoLibre"];

export const FALTAN_DATOS = "Faltan la persona o la fecha de devolución";
export const FECHA_NO_VALIDA = "La fecha de devolución no es válida";
export const NO_EXISTE = "No existe el equipo";
export const YA_PRESTADO = "El equipo ya está prestado";
export const NO_PRESTADO = "El equipo no está prestado";

/** Un préstamo o una devolución rechazados, con el código y el mensaje que da la API. */
export class PrestamoRechazado extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "PrestamoRechazado";
  }
}

/** El préstamo en curso de un equipo, como lo guarda este contexto. Su id es el del equipo. */
export interface PrestamoActivo {
  equipo: string;
  persona: string;
  devolucion: string;
}

export const PRESTAMOS_ACTIVOS = "prestamos_activos";

/** El estado del equipo: libre, sin persona ni fecha, o prestado, con las del préstamo en curso. */
function estado(id: string, nombre: string, prestamo: PrestamoActivo | undefined): Equipo {
  if (!prestamo) return { id, nombre, prestado: false };
  return { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion };
}

/** Todos los equipos dados de alta con su préstamo en curso, si lo tienen, ordenados por nombre. */
export async function listarEquipos(almacen: Almacen): Promise<Equipo[]> {
  const [equipos, prestamos] = await Promise.all([listarEquiposDadosDeAlta(almacen), almacen.listar<PrestamoActivo>(PRESTAMOS_ACTIVOS)]);
  const porEquipo = new Map(prestamos.map((p) => [p.equipo, p]));
  return equipos
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((e) => estado(e.id, e.nombre, porEquipo.get(e.id)));
}

/** Si el texto es una fecha AAAA-MM-DD que existe en el calendario: «2026-02-30» no lo es. */
export function esFechaReal(texto: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) return false;
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/** El campo del cuerpo de la petición, si el cuerpo es un objeto; si no, undefined. */
function campo(cuerpo: unknown, nombre: "persona" | "devolucion"): unknown {
  return cuerpo !== null && typeof cuerpo === "object" ? (cuerpo as Record<string, unknown>)[nombre] : undefined;
}

/**
 * Presta un equipo a una persona hasta una fecha de devolución, que puede ser pasada. Rechaza, en este orden: la persona o
 * la fecha que faltan, no son un texto o están vacías (400), la fecha que no existe (400), el equipo que no existe (404) y
 * el que ya está prestado (409). El préstamo se lee y se crea en una transacción, así que dos préstamos a la vez del mismo
 * equipo no pasan los dos (ADR 0002).
 */
export async function prestarEquipo(almacen: Almacen, id: string, cuerpo: unknown): Promise<EquipoPrestado> {
  const persona = campo(cuerpo, "persona");
  const devolucion = campo(cuerpo, "devolucion");
  if (typeof persona !== "string" || persona.trim() === "" || typeof devolucion !== "string" || devolucion.trim() === "") {
    throw new PrestamoRechazado(400, FALTAN_DATOS);
  }
  if (!esFechaReal(devolucion)) throw new PrestamoRechazado(400, FECHA_NO_VALIDA);
  const equipo = await obtenerEquipo(almacen, id);
  if (!equipo) throw new PrestamoRechazado(404, NO_EXISTE);
  const prestamo: PrestamoActivo = { equipo: equipo.id, persona: persona.trim(), devolucion };
  return almacen.transaccion(async (tx) => {
    if (await tx.obtener<PrestamoActivo>(PRESTAMOS_ACTIVOS, equipo.id)) throw new PrestamoRechazado(409, YA_PRESTADO);
    tx.guardar(PRESTAMOS_ACTIVOS, equipo.id, prestamo);
    return { id: equipo.id, nombre: equipo.nombre, prestado: true, persona: prestamo.persona, devolucion };
  });
}

/**
 * Apunta la devolución de un equipo prestado: borra su préstamo en curso y el equipo queda libre, listo para prestarlo otra
 * vez. Rechaza el equipo que no existe (404) y el que no está prestado (409). El préstamo se lee y se borra en una
 * transacción, así que de dos devoluciones a la vez del mismo equipo solo pasa una.
 */
export async function devolverEquipo(almacen: Almacen, id: string): Promise<EquipoLibre> {
  const equipo = await obtenerEquipo(almacen, id);
  if (!equipo) throw new PrestamoRechazado(404, NO_EXISTE);
  return almacen.transaccion(async (tx) => {
    if (!(await tx.obtener<PrestamoActivo>(PRESTAMOS_ACTIVOS, equipo.id))) throw new PrestamoRechazado(409, NO_PRESTADO);
    tx.borrar(PRESTAMOS_ACTIVOS, equipo.id);
    return { id: equipo.id, nombre: equipo.nombre, prestado: false };
  });
}
