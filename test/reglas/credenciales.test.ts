// Ningún checkout deja el GITHUB_TOKEN en .git/config mientras corre el código del repositorio (G6 de la auditoría de
// seguridad del harness, harness#1249). El código de una PR, que puede haber escrito un modelo, podría leerlo y usarlo
// mientras dura el job. Es el control G5, que el harness ya tiene en sus workflows.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const WORKFLOWS = join(import.meta.dirname, "..", "..", ".github", "workflows");
interface Paso { uses?: string; with?: Record<string, unknown> }
interface Workflow { jobs: Record<string, { steps?: Paso[] }> }

// Los únicos checkout que guardan el token, con su motivo. Ninguno ejecuta código de la PR ni de la aplicación:
// - el bucle hace git pull de la rama base con el GITHUB_TOKEN del job, que en el contenido solo puede leer;
// - trailers, suite, tareas y revisor de ci.yml sacan la rama base y traen la PR con git fetch, que en un repositorio
//   privado necesita el token; solo leen el diff con los scripts de la base.
const CON_CREDENCIALES = new Set(["diverger-bucle.yml/bucle/1", "ci.yml/trailers/1", "ci.yml/suite/1", "ci.yml/tareas/1",
  "ci.yml/revisor/1"]);

const checkouts = readdirSync(WORKFLOWS)
  .filter((nombre) => /\.ya?ml$/.test(nombre))
  .flatMap((nombre) => {
    const wf = parse(readFileSync(join(WORKFLOWS, nombre), "utf8")) as Workflow;
    return Object.entries(wf.jobs).flatMap(([job, cuerpo]) =>
      (cuerpo.steps ?? []).filter((p) => p.uses?.startsWith("actions/checkout@"))
        .map((paso, i) => ({ donde: `${nombre}/${job}/${i + 1}`, paso })));
  });

describe("credenciales de los checkout", () => {
  it("cada checkout lleva persist-credentials: false, salvo los que guardan el token con su motivo", () => {
    expect(checkouts.length).toBeGreaterThan(0);
    for (const { donde, paso } of checkouts) {
      if (CON_CREDENCIALES.has(donde)) continue;
      expect(paso.with?.["persist-credentials"], donde).toBe(false);
    }
  });

  it("los que guardan el token siguen existiendo: la excepción no se queda vieja", () => {
    for (const donde of CON_CREDENCIALES) expect(checkouts.map((c) => c.donde)).toContain(donde);
  });
});
