// La versión de la plantilla y sus rutas (DivergerThinking/Diverger-ExP-Harness#1462, ADR 0104 del harness). Una
// aplicación creada desde la plantilla conserva .diverger/plantilla.json: con él, /diverger:setup actualizar sabe de qué
// versión salió y qué rutas son de la plantilla. El CI falla si la versión no es la del CHANGELOG, si una ruta no existe
// o si una ruta es de la aplicación.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(import.meta.dirname, "..", "..");

interface Plantilla {
  repository: string;
  version: string;
  paths: string[];
  exclude: string[];
}

const plantilla = JSON.parse(readFileSync(join(RAIZ, ".diverger", "plantilla.json"), "utf8")) as Plantilla;

// Lo que escriben los workers, design o el equipo de la aplicación: nunca es de la plantilla.
const DE_LA_APLICACION = ["src", "spec", "tests/aceptacion", "web/App.tsx", "web/App.test.tsx", "app/contextos.ts",
  "README.md", "CLAUDE.md", ".claude", ".diverger/settings.json"];

const dentro = (ruta: string, de: string) => ruta === de || ruta.startsWith(`${de}/`) || de.startsWith(`${ruta}/`);

describe("versión de la plantilla", () => {
  it("es la del CHANGELOG y nombra este repositorio", () => {
    expect(plantilla.repository).toBe("DivergerThinking/diverger-golden-path");
    expect(plantilla.version).toMatch(/^\d+\.\d+\.\d+$/);
    const changelog = readFileSync(join(RAIZ, "CHANGELOG.md"), "utf8");
    expect(/^## \[(\d+\.\d+\.\d+)\] - \d{4}-\d{2}-\d{2}$/m.exec(changelog)?.[1]).toBe(plantilla.version);
  });

  it("cada ruta y cada excepción existen, sin repetirse", () => {
    for (const ruta of [...plantilla.paths, ...plantilla.exclude]) {
      expect(existsSync(join(RAIZ, ruta)), ruta).toBe(true);
      expect(ruta, ruta).toMatch(/^[^/][^\\]*[^/]$/);
    }
    expect(new Set(plantilla.paths).size).toBe(plantilla.paths.length);
    expect(plantilla.paths).toContain(".diverger/plantilla.json");
  });

  it("cada excepción está dentro de una ruta de la plantilla", () => {
    for (const ruta of plantilla.exclude) {
      expect(plantilla.paths.some((de) => ruta.startsWith(`${de}/`)), ruta).toBe(true);
    }
    expect(plantilla.exclude).toContain(".github/CODEOWNERS");
  });

  it("ninguna ruta es de la aplicación", () => {
    for (const ruta of plantilla.paths) {
      for (const suya of DE_LA_APLICACION) {
        expect(dentro(ruta, suya), `${ruta} toca ${suya}`).toBe(false);
      }
    }
  });
});
