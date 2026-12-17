// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as equiposDeLaOficina, obtenerEquipo } from "../equipos/index.js";
import type { components } from "./api.gen.js";

/** Un equipo con su estado, como lo da GET /api/equipos: los prestados llevan también la persona y la devolución. */
export type EstadoEquipo = components["schemas"]["Equipo"];
export type EquipoPrestado = components["schemas"]["EquipoPrestado"];
export type EquipoLibre = components["schemas"]["EquipoLibre"];

export const FALTAN_DATOS = "Faltan la persona o la fecha de devolución";
export const FECHA_NO_VALIDA = "La fecha de devolución no es válida";
export const NO_EXISTE = "No existe el equipo";
export const YA_PRESTADO = "El equipo ya está prestado";
export const NO_PRESTADO = "El equipo no está prestado";

export type ResultadoPrestamo =
  | { ok: true; equipo: EquipoPrestado }
  | { ok: false; status: 400 | 404 | 409; error: string };

export type ResultadoDevolucion =
  | { ok: true; equipo: EquipoLibre }
  | { ok: false; status: 404 | 409; error: string };

/** Un documento por equipo prestado; su id es el del equipo. */
export const PRESTAMOS = "prestamos_activos";

/** El préstamo activo de un equipo. Existe mientras el equipo no se devuelve. */
export interface PrestamoActivo {
  equipo: string;
  persona: string;
  devolucion: string;
}

/** Todos los equipos de la oficina con su estado, ordenados por nombre: junta los equipos con los préstamos activos. */
export async function listarEquipos(almacen: Almacen): Promise<EstadoEquipo[]> {
  const [equipos, prestamos] = await Promise.all([equiposDeLaOficina(almacen), almacen.listar<PrestamoActivo>(PRESTAMOS)]);
  const porEquipo = new Map(prestamos.map((p) => [p.equipo, p]));
  return equipos.map(({ id, nombre }): EstadoEquipo => {
    const prestamo = porEquipo.get(id);
    return prestamo
      ? { id, nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
      : { id, nombre, prestado: false };
  });
}

/** El texto sin espacios en los bordes, o null si no es un texto o queda vacío. */
function textoDe(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio === "" ? null : limpio;
}

/** Si el texto es AAAA-MM-DD y esa fecha existe en el calendario: «2026-02-30» no vale. */
export function esFechaReal(texto: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!partes) return false;
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

/**
 * Presta un equipo (HU-PRE-01). Comprueba, en este orden, los datos que faltan, la fecha, que el equipo exista y que no
 * esté prestado. El préstamo se crea en una transacción que lo lee antes: dos préstamos a la vez del mismo equipo no
 * pueden guardarse los dos (ADR 0002). La fecha se guarda y se devuelve igual que llega; una fecha pasada vale.
 */
export async function prestarEquipo(almacen: Almacen, id: string, cuerpo: unknown): Promise<ResultadoPrestamo> {
  const datos = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { persona?: unknown; devolucion?: unknown }) : {};
  const persona = textoDe(datos.persona);
  const devolucion = typeof datos.devolucion === "string" ? datos.devolucion : null;
  if (persona === null || devolucion === null || textoDe(devolucion) === null) return { ok: false, status: 400, error: FALTAN_DATOS };
  if (!esFechaReal(devolucion)) return { ok: false, status: 400, error: FECHA_NO_VALIDA };
  const equipo = await obtenerEquipo(almacen, id);
  if (!equipo) return { ok: false, status: 404, error: NO_EXISTE };
  return almacen.transaccion<ResultadoPrestamo>(async (tx) => {
    if (await tx.obtener<PrestamoActivo>(PRESTAMOS, equipo.id)) return { ok: false, status: 409, error: YA_PRESTADO };
    tx.guardar(PRESTAMOS, equipo.id, { equipo: equipo.id, persona, devolucion } satisfies PrestamoActivo);
    return { ok: true, equipo: { id: equipo.id, nombre: equipo.nombre, prestado: true, persona, devolucion } };
  });
}

/**
 * Apunta la devolución de un equipo (HU-PRE-02). Si el equipo no existe, 404; si no está prestado, 409. El préstamo se
 * borra en una transacción que lo lee antes: dos devoluciones a la vez del mismo equipo no pueden darse las dos por
 * buenas (ADR 0002).
 */
export async function devolverEquipo(almacen: Almacen, id: string): Promise<ResultadoDevolucion> {
  const equipo = await obtenerEquipo(almacen, id);
  if (!equipo) return { ok: false, status: 404, error: NO_EXISTE };
  return almacen.transaccion<ResultadoDevolucion>(async (tx) => {
    if (!(await tx.obtener<PrestamoActivo>(PRESTAMOS, equipo.id))) return { ok: false, status: 409, error: NO_PRESTADO };
    tx.borrar(PRESTAMOS, equipo.id);
    return { ok: true, equipo: { id: equipo.id, nombre: equipo.nombre, prestado: false } };
  });
}
