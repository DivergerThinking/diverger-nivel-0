// Tipos de scripts/revision.mjs, para sus tests (harness#1503).
export type Veredicto = "aprueba" | "bloquea" | "ninguno";
export function marca(veredicto: Veredicto, sha: string): string;
export function noRevisable(pr: unknown, datos: { repo: string; rama: string; base?: string }): string;
export function cambiosNoAdmitidos(crudo: string, ficheroTarea: string): string[];
export function veredictoFinal(auditor: string | undefined, revisor: string | undefined): Veredicto;
export function bloque(texto: string): string;
export function comentario(veredicto: Veredicto, datos: { sha: string; informe: string; coste: string; ejecucion: string }): string;
export function ejecucionDelCI(respuesta: unknown): { id: number; status: string } | undefined;
export function repetirRevisor(opciones: { repo: string; sha: string; leer?: (ruta: string) => unknown;
  repetir?: (ruta: string) => unknown; esperar?: (ms: number) => Promise<unknown>; vueltas?: number }):
  Promise<"repetido" | "en-verde" | "sin-job" | "sin-acabar">;
