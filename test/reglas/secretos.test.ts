// Análisis de secretos (secretos.yml, RQ.035) con la configuración de .github/gitleaks.toml: las reglas por defecto
// de gitleaks y una sola excepción, los identificadores de historias y tareas del plan, que la regla generic-api-key
// tomaba por claves en una línea con «API» (diverger-nivel-0#166, 06/12/2026).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(import.meta.dirname, "..", "..");
const WORKFLOW = readFileSync(join(RAIZ, ".github", "workflows", "secretos.yml"), "utf8");
const CONFIG = readFileSync(join(RAIZ, ".github", "gitleaks.toml"), "utf8");

function excepcion(): RegExp {
  const patron = /regexes = \['''(.+)'''\]/.exec(CONFIG)?.[1];
  if (!patron) throw new Error("gitleaks.toml no tiene la excepción de los identificadores");
  return new RegExp(patron);
}

describe("secretos.yml", () => {
  it("analiza con la configuración de .github/gitleaks.toml", () => {
    expect(WORKFLOW).toContain("--config .github/gitleaks.toml");
  });

  it("conserva las reglas por defecto de gitleaks", () => {
    expect(CONFIG).toMatch(/\[extend\]\s+useDefault = true/);
  });

  it("no da por clave un identificador de historia o tarea", () => {
    for (const id of ["HU-EQU-01-equipos", "HU-API-03-prestamos", "EN-OPS-04"]) {
      expect(excepcion().test(id), id).toBe(true);
    }
  });

  it("sigue dando por clave lo que no es un identificador", () => {
    for (const valor of ["Zx9Kq2Lm8Rt4Vb7Np3Ws", "HU-EQU-01-equipos-Zx9Kq2Lm8RT4", "ghp_HU-EQU-01"]) {
      expect(excepcion().test(valor), valor).toBe(false);
    }
  });
});
