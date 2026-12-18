// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero, solo index.ts.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposGuardados, obtenerEquipo } from "../equipos/index.js";
import type { components } from "./api.gen.js";

export type EquipoConEstado = components["schemas"]["EquipoConEstado"];

export const FALTAN_DATOS = "Faltan la persona o la fecha de devolución";
export const FECHA_NO_VALIDA = "La fecha de devolución no es válida";
export const NO_EXISTE = "No existe el equipo";
export const YA_PRESTADO = "El equipo ya está prestado";
export const NO_PRESTADO = "El equipo no está prestado";

/** Un préstamo activo: uno por equipo, con el id del equipo como id del documento (ADR 0002). */
export interface Prestamo {
  id: string;
  persona: string;
  devolucion: string;
}

/** La colección del contexto, escrita solo por él. */
export const COLECCION = "prestamos";

/**
 * Los equipos dados de alta, ordenados por nombre, con su estado: los prestados llevan la persona y la fecha de
 * devolución; los libres, solo prestado false.
 */
export async function listarEquipos(almacen: Almacen): Promise<EquipoConEstado[]> {
  const [equipos, prestamos] = await Promise.all([listarEquiposGuardados(almacen), almacen.listar<Prestamo>(COLECCION)]);
  const porEquipo = new Map(prestamos.map((p) => [p.id, p]));
  return equipos.map(({ id, nombre }) => {
    const prestamo = porEquipo.get(id);
    return prestamo
      ? { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
      : { id, nombre, prestado: false };
  });
}

/** Si el texto es una fecha AAAA-MM-DD que existe («2026-02-30» no). Una fecha pasada vale. */
export function esFechaValida(texto: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) return false;
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

export type ResultadoPrestamo =
  | { ok: true; equipo: EquipoConEstado }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Presta el equipo a una persona hasta la fecha de devolución, que se guarda igual que llegó. Dentro de una transacción:
 * dos préstamos a la vez del mismo equipo no pueden pasar los dos (ADR 0002).
 */
export async function prestarEquipo(almacen: Almacen, id: string, cuerpo: unknown): Promise<ResultadoPrestamo> {
  const { persona, devolucion } = datosDelCuerpo(cuerpo);
  return almacen.transaccion<ResultadoPrestamo>(async (tx) => {
    const equipo = await obtenerEquipo(tx, id);
    if (!equipo) return { ok: false, status: 404, error: NO_EXISTE };
    if (!persona || !devolucion) return { ok: false, status: 400, error: FALTAN_DATOS };
    if (!esFechaValida(devolucion)) return { ok: false, status: 400, error: FECHA_NO_VALIDA };
    if (await tx.obtener<Prestamo>(COLECCION, equipo.id)) return { ok: false, status: 409, error: YA_PRESTADO };
    const prestamo: Prestamo = { id: equipo.id, persona, devolucion };
    tx.guardar(COLECCION, prestamo.id, prestamo);
    return { ok: true, equipo: { id: equipo.id, nombre: equipo.nombre, prestado: true, persona, devolucion } };
  });
}

export type ResultadoDevolucion =
  | { ok: true; equipo: EquipoConEstado }
  | { ok: false; status: 404 | 409; error: string };

/**
 * Apunta la devolución del equipo: borra su préstamo activo y el equipo vuelve a estar libre. Dentro de una transacción:
 * dos devoluciones a la vez del mismo equipo no pueden pasar las dos.
 */
export async function devolverEquipo(almacen: Almacen, id: string): Promise<ResultadoDevolucion> {
  return almacen.transaccion<ResultadoDevolucion>(async (tx) => {
    const equipo = await obtenerEquipo(tx, id);
    if (!equipo) return { ok: false, status: 404, error: NO_EXISTE };
    if (!(await tx.obtener<Prestamo>(COLECCION, equipo.id))) return { ok: false, status: 409, error: NO_PRESTADO };
    tx.borrar(COLECCION, equipo.id);
    return { ok: true, equipo: { id: equipo.id, nombre: equipo.nombre, prestado: false } };
  });
}

function datosDelCuerpo(cuerpo: unknown): { persona: string; devolucion: string } {
  if (!cuerpo || typeof cuerpo !== "object") return { persona: "", devolucion: "" };
  const { persona, devolucion } = cuerpo as { persona?: unknown; devolucion?: unknown };
  return {
    persona: typeof persona === "string" ? persona.trim() : "",
    devolucion: typeof devolucion === "string" ? devolucion.trim() : "",
  };
}
