// Tipos de scripts/analisis-semanal.mjs, para sus tests (harness#1331).
export const TITULO: string;
export interface Hallazgo { clave: string; texto: string }
export interface Resultado { hallazgos?: Hallazgo[]; error?: string }
export function deDependencias(auditoria: unknown, fichero: unknown, hoy: string): Hallazgo[];
export function deImagen(informe: unknown): Hallazgo[];
export function deCodigo(alertas: unknown): Hallazgo[];
export function cuerpo(datos: { resultados: Record<"dependencias" | "imagen" | "codigo", Resultado>; hoy: string; rama: string;
  ejecucion: string }): string;
export function clavesDe(texto: string): string[];
export function publicar(datos: { titulo: string; texto: string; limpia: boolean; repositorio: string; gh: (argumentos: string[]) => string }):
  { issue: number | null; accion: string };
export function principal(opciones?: { entorno?: Record<string, string | undefined>; gh?: (argumentos: string[]) => string;
  auditar?: () => string; leer?: (ruta: string) => string }): { issue: number | null; accion: string };
