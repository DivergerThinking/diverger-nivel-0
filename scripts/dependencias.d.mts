// Tipos de scripts/dependencias.mjs, para sus tests (harness#1100).
export const TITULO_CI: string;
export const TITULO_AUDITORIA: string;
export const TITULO_ESTADO: string;
export const PREFIJO_APLAZADA: string;
export const ETIQUETA: string;
export interface Aviso { gravedad: string; titulo: string; url: string }
export interface Fila { paquete: string; actual: string; deseada: string; ultima: string; salto: string }
export function actualizacionDeTitulo(titulo: string): { paquete: string; desde: string; hasta: string } | null;
export function salto(desde: string, hasta: string): "mayor" | "menor" | "parche";
export function avisosPorPaquete(auditoria: unknown): Record<string, Aviso[]>;
export function cuerpoAplazada(datos: { pr?: string; titulo: string; url?: string; quien?: string; avisos?: Aviso[] }): string;
export function desactualizadas(outdated: unknown): Fila[];
export function cuerpoEstado(datos: { hoy: string; filas: Fila[]; avisos: Record<string, Aviso[]>;
  aplazadas?: { number: number; title: string }[]; errores?: string[] }): string;
export function ejecutarNpmOutdated(): string;
export type Gh = (argumentos: string[]) => string;
export interface Resultado { issue: number | null; nueva: boolean }
export function cuerpoCiRoto(datos: { prs: unknown; rama?: string; ejecucion?: string }): string;
export function cuerpoAuditoria(datos: { errores?: string[]; porCaducar?: string[]; hoy: string }): string | null;
export function avisar(datos: { titulo: string; cuerpo: string; gh: Gh; etiqueta?: string }): Resultado;
export function reescribir(datos: { titulo: string; cuerpo: string; gh: Gh }): Resultado;
export function principal(modo: string, opciones?: { entorno?: Record<string, string | undefined>; gh?: Gh;
  auditar?: () => string; leer?: (ruta: string) => string; anticuadas?: () => string }): Resultado;
