// El repositorio en el que corren los tests, para los que solo valen en la propia plantilla: test/reglas/ llega también a
// los niveles y a las aplicaciones generadas.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(import.meta.dirname, "..", "..");

// El de GitHub Actions o, en local, el del remoto origin. null si no se sabe, como en el contenedor del worker, que no
// tiene ni lo uno ni lo otro.
export function repositorioPropio(env: Record<string, string | undefined>, origen: () => string): string | null {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    return /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(origen().trim())?.[1] ?? null;
  } catch {
    return null;
  }
}

const { repository } = JSON.parse(readFileSync(join(RAIZ, ".diverger", "plantilla.json"), "utf8")) as { repository: string };

const propio = repositorioPropio(process.env, () =>
  execFileSync("git", ["remote", "get-url", "origin"], { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));

export const esLaPlantilla = propio?.toLowerCase() === repository.toLowerCase();
