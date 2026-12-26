// Tipos de scripts/auditar-dependencias.mjs, para sus tests (harness#1100).
export const EXCEPCIONES: string;
export const GRAVES: string[];
export const DIAS_MAXIMOS: number;
export const DIAS_DE_AVISO: number;
export function porCaducar(fichero: unknown, hoy: string, ruta?: string): string[];
export function evaluar(auditoria: unknown, fichero: unknown, hoy: string, ruta?: string):
  { errores: string[]; aceptados: string[]; sobran: string[] };
export function ejecutarNpmAudit(): string;
