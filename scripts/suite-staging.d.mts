// Tipos de scripts/suite-staging.mjs, para sus tests (harness#1098).
import type { Criterio, Pasos } from "../test/reglas/pasos.js";
export interface Fila { historia: string; criterio: number; resultado: "pasa" | "falla" | "omitido"; detalle: string }
export function motivoDeOmitir(pasos: Pasos, criterio: Criterio, hechas: Set<string>): string | null;
export function pasarSuite(raiz: string, url: string, tokens: { it: string; empleado: string }): Promise<Fila[]>;
export function resumir(filas: Fila[]): string;
