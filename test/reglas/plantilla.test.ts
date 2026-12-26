// La versión de la plantilla y sus rutas (DivergerThinking/Diverger-ExP-Harness#1462, ADR 0104 del harness). Una
// aplicación creada desde la plantilla conserva .diverger/plantilla.json: con él, /diverger:setup actualizar sabe de qué
// versión salió y qué rutas son de la plantilla. El CI falla si la versión no es la del CHANGELOG, si una ruta no existe
// o si una ruta es de la aplicación. La versión solo se compara con el CHANGELOG en la propia plantilla: un nivel no
// tiene CHANGELOG.md, y el de una aplicación es el de la versión de la que salió, porque /diverger:setup actualizar sube
// plantilla.json pero no el CHANGELOG, que no es una ruta de la plantilla (harness#1478).
import { execFileSync } from "node:child_process";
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

// El repositorio en el que corren los tests: el de GitHub Actions o, en local, el del remoto origin. null si no se sabe,
// como en el contenedor del worker, que no tiene ni lo uno ni lo otro.
function repositorioPropio(env: Record<string, string | undefined>, origen: () => string): string | null {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    return /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origen().trim())?.[1] ?? null;
  } catch {
    return null;
  }
}

const propio = repositorioPropio(process.env, () =>
  execFileSync("git", ["remote", "get-url", "origin"], { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const esLaPlantilla = propio?.toLowerCase() === plantilla.repository.toLowerCase();

const dentro = (ruta: string, de: string) => ruta === de || ruta.startsWith(`${de}/`) || de.startsWith(`${ruta}/`);

describe("en qué repositorio corren los tests", () => {
  const sinOrigen = () => { throw new Error("no hay remoto origin"); };

  it("en GitHub Actions es GITHUB_REPOSITORY, aunque haya otro origin", () => {
    expect(repositorioPropio({ GITHUB_REPOSITORY: "acme/prestamos" }, () => "https://github.com/DivergerThinking/diverger-golden-path.git"))
      .toBe("acme/prestamos");
  });

  it("en local es el del remoto origin, por https o por ssh", () => {
    expect(repositorioPropio({}, () => "https://github.com/DivergerThinking/diverger-golden-path.git\n"))
      .toBe("DivergerThinking/diverger-golden-path");
    expect(repositorioPropio({}, () => "git@github.com:DivergerThinking/diverger-nivel-0.git"))
      .toBe("DivergerThinking/diverger-nivel-0");
    expect(repositorioPropio({}, () => "https://github.com/DivergerThinking/diverger-golden-path"))
      .toBe("DivergerThinking/diverger-golden-path");
  });

  it("sin GITHUB_REPOSITORY ni un origin de GitHub, no se sabe y la comparación con el CHANGELOG se salta", () => {
    expect(repositorioPropio({}, sinOrigen)).toBeNull();
    expect(repositorioPropio({ GITHUB_REPOSITORY: "" }, () => "/tmp/clon-local")).toBeNull();
  });
});

describe("versión de la plantilla", () => {
  it("nombra la plantilla y una versión con tres números", () => {
    expect(plantilla.repository).toBe("DivergerThinking/diverger-golden-path");
    expect(plantilla.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  // En un nivel o en una aplicación generada se salta: su CHANGELOG, si lo tiene, no es el de la plantilla.
  it.runIf(esLaPlantilla)("en la propia plantilla, es la de la primera entrada del CHANGELOG", () => {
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
