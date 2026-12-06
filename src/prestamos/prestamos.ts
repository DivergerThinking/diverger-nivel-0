// Lógica interna del contexto «prestamos»: los demás contextos no pueden importar este fichero.
import type { Almacen } from "../../lib/datos.js";
import { listarEquipos as listarEquiposDadosDeAlta, obtenerEquipo } from "../equipos/index.js";
import type { components } from "./api.gen.js";

/** Vista de equipo: el equipo de «Equipos» con su préstamo activo, si lo tiene. */
export type VistaDeEquipo = components["schemas"]["Equipo"];

/** El préstamo activo de un equipo, como se guarda: como mucho uno por equipo, con el id del equipo como id (ADR 0003). */
export interface PrestamoActivo {
  idEquipo: string;
  persona: string;
  devolucion: string;
}

/** Colecciones del contexto, con su id delante (lib/datos.ts). */
export const PRESTAMOS_ACTIVOS = "prestamos_activos";

export const FALTAN_DATOS = "Faltan la persona o la fecha de devolución";
export const FECHA_NO_VALIDA = "La fecha de devolución no es válida";
export const NO_EXISTE_EL_EQUIPO = "No existe el equipo";
export const YA_PRESTADO = "El equipo ya está prestado";
export const NO_PRESTADO = "El equipo no está prestado";

/** Un error de un préstamo con el código HTTP que le corresponde. */
export class ErrorDePrestamos extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorDePrestamos";
  }
}

/** Fecha de devolución: texto AAAA-MM-DD de una fecha que existe («2026-02-30» no vale). Una fecha pasada vale. */
export function esFechaDeDevolucionValida(fecha: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!partes) return false;
  const [anio, mes, dia] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const dato = new Date(Date.UTC(anio, mes - 1, dia));
  return dato.getUTCFullYear() === anio && dato.getUTCMonth() === mes - 1 && dato.getUTCDate() === dia;
}

function textoDe(entrada: unknown, campo: "persona" | "devolucion"): string {
  if (typeof entrada !== "object" || entrada === null) return "";
  const valor = (entrada as Record<string, unknown>)[campo];
  return typeof valor === "string" ? valor.trim() : "";
}

/** La persona y la fecha de devolución de la petición; lanza ErrorDePrestamos 400 si falta alguna o la fecha no existe. */
function datosDelPrestamo(entrada: unknown): { persona: string; devolucion: string } {
  const persona = textoDe(entrada, "persona");
  const devolucion = textoDe(entrada, "devolucion");
  if (!persona || !devolucion) throw new ErrorDePrestamos(400, FALTAN_DATOS);
  if (!esFechaDeDevolucionValida(devolucion)) throw new ErrorDePrestamos(400, FECHA_NO_VALIDA);
  return { persona, devolucion };
}

/**
 * Presta el equipo a la persona hasta la fecha de devolución. Lanza ErrorDePrestamos si el equipo no existe (404),
 * faltan datos o la fecha no es válida (400) o ya está prestado (409). Lee y escribe en una transacción, así que dos
 * peticiones a la vez no prestan dos veces el mismo equipo (ADR 0003).
 */
export function prestarEquipo(almacen: Almacen, idEquipo: string, entrada: unknown): Promise<VistaDeEquipo> {
  return almacen.transaccion(async (tx) => {
    const equipo = await obtenerEquipo(tx, idEquipo);
    if (!equipo) throw new ErrorDePrestamos(404, NO_EXISTE_EL_EQUIPO);
    const { persona, devolucion } = datosDelPrestamo(entrada);
    if (await tx.obtener<PrestamoActivo>(PRESTAMOS_ACTIVOS, idEquipo)) throw new ErrorDePrestamos(409, YA_PRESTADO);
    const prestamo: PrestamoActivo = { idEquipo, persona, devolucion };
    tx.guardar(PRESTAMOS_ACTIVOS, idEquipo, prestamo);
    return { id: equipo.id, nombre: equipo.nombre, prestado: true, persona, devolucion };
  });
}

/**
 * Apunta la devolución del equipo: borra su préstamo activo y lo deja libre. Lanza ErrorDePrestamos si el equipo no
 * existe (404) o no está prestado (409). Lee y borra en una transacción, así que dos devoluciones a la vez no salen
 * bien las dos (ADR 0003).
 */
export function devolverEquipo(almacen: Almacen, idEquipo: string): Promise<VistaDeEquipo> {
  return almacen.transaccion(async (tx) => {
    const equipo = await obtenerEquipo(tx, idEquipo);
    if (!equipo) throw new ErrorDePrestamos(404, NO_EXISTE_EL_EQUIPO);
    if (!(await tx.obtener<PrestamoActivo>(PRESTAMOS_ACTIVOS, idEquipo))) throw new ErrorDePrestamos(409, NO_PRESTADO);
    tx.borrar(PRESTAMOS_ACTIVOS, idEquipo);
    return { id: equipo.id, nombre: equipo.nombre, prestado: false };
  });
}

/** Todos los equipos dados de alta con su estado de préstamo; los prestados, con la persona y la fecha de devolución. */
export async function listarEquipos(almacen: Almacen): Promise<VistaDeEquipo[]> {
  const [equipos, prestamos] = await Promise.all([
    listarEquiposDadosDeAlta(almacen),
    almacen.listar<PrestamoActivo>(PRESTAMOS_ACTIVOS),
  ]);
  const prestamoDe = new Map(prestamos.map((p) => [p.idEquipo, p]));
  return equipos
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((equipo): VistaDeEquipo => {
      const prestamo = prestamoDe.get(equipo.id);
      return prestamo
        ? { id: equipo.id, nombre: equipo.nombre, prestado: true, persona: prestamo.persona, devolucion: prestamo.devolucion }
        : { id: equipo.id, nombre: equipo.nombre, prestado: false };
    });
}
