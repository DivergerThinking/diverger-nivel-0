// Trailers de autoría (EN-OPS-02): el hook los añade a los commits de un agente y el CI falla si
// un commit de agente no los lleva. Los commits del harness dicen además qué persona lo lanzó, y el CI
// lo compara con quien lanzó la ejecución (EN-OPS-06). Se prueba sobre un repositorio git real y, para
// quién lanzó la ejecución, con una API de GitHub de mentira.
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { arrancar, lanzadoPorElBucle, PERSONAS, REPO, type Datos } from "./github-falso.js";

const RAIZ = join(import.meta.dirname, "..", "..");
const SCRIPT = join(RAIZ, "scripts", "trailers.mjs");
const HOOKS = join(RAIZ, "scripts", "git-hooks");
// Las comprobaciones del worker corren en un contenedor sin git (harness#533): ahí estas pruebas se saltan, y
// el CI de la PR las ejecuta en el runner, que sí lo tiene.
const HAY_GIT = spawnSync("git", ["--version"]).status === 0;
const AGENTE = { DIVERGER_ROL: "Desarrollador", DIVERGER_MODELO: "claude-sonnet-5-5", DIVERGER_TAREA: "TA-004" };

let repo = "";
let servidor: Server | undefined;

function git(args: string[], env: Record<string, string> = {}): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", env: { ...process.env, ...env } });
}

function commit(mensaje: string, env: Record<string, string> = {}): void {
  writeFileSync(join(repo, "fichero.txt"), `${mensaje}\n${String(Math.random())}\n`);
  git(["add", "fichero.txt"]);
  git(["commit", "-q", "-m", mensaje], env);
}

function comprobar(): { codigo: number | null; errores: string } {
  const r = spawnSync(process.execPath, [SCRIPT, "base..HEAD"], { cwd: repo, encoding: "utf8" });
  return { codigo: r.status, errores: r.stderr };
}

beforeEach(() => {
  if (!HAY_GIT) return;
  repo = mkdtempSync(join(tmpdir(), "trailers-"));
  git(["init", "-q", "-b", "main"]);
  git(["config", "user.name", "Prueba"]);
  git(["config", "user.email", "prueba@example.com"]);
  git(["config", "commit.gpgsign", "false"]);
  git(["config", "core.autocrlf", "false"]);
  git(["config", "core.hooksPath", HOOKS]);
  commit("inicio");
  git(["tag", "base"]);
});

afterEach(() => {
  if (repo) rmSync(repo, { recursive: true, force: true });
  servidor?.close();
  servidor = undefined;
});

describe.skipIf(!HAY_GIT)("trailers de autoría", () => {
  it("el hook añade rol, modelo y tarea al commit del worker y el CI lo acepta", () => {
    commit("feat: préstamo de equipos", AGENTE);
    const mensaje = git(["log", "-1", "--format=%B"]);
    expect(mensaje).toContain("Diverger-Rol: Desarrollador");
    expect(mensaje).toContain("Diverger-Modelo: claude-sonnet-5-5");
    expect(mensaje).toContain("Diverger-Tarea: TA-004");
    expect(comprobar()).toEqual({ codigo: 0, errores: "" });
  });

  it("los commits de personas no necesitan trailers", () => {
    commit("docs: README");
    expect(comprobar()).toEqual({ codigo: 0, errores: "" });
  });

  it("el CI falla con un commit de agente sin el trailer de tarea", () => {
    git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
    commit("feat: algo\n\nDiverger-Rol: Desarrollador\nDiverger-Modelo: claude-sonnet-5-5");
    const { codigo, errores } = comprobar();
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta el trailer de tarea (Diverger-Tarea)");
    expect(errores).not.toContain("Falta el trailer de rol");
  });

  it("un commit con Co-Authored-By de Claude y sin trailers es de agente", () => {
    git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
    commit("fix: algo\n\nCo-Authored-By: Claude <noreply@anthropic.com>");
    const { codigo, errores } = comprobar();
    expect(codigo).toBe(1);
    expect(errores.split("\n").filter(Boolean)).toHaveLength(3);
  });

  it("el hook falla si hay tarea pero faltan el rol o el modelo", () => {
    writeFileSync(join(repo, "fichero.txt"), "x\n");
    git(["add", "fichero.txt"]);
    const r = spawnSync("git", ["commit", "-q", "-m", "feat: x"], {
      cwd: repo, encoding: "utf8", env: { ...process.env, DIVERGER_TAREA: "TA-004" },
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("Faltan DIVERGER_ROL o DIVERGER_MODELO");
  });
});

// Commit del harness como lo hace el worker: autor diverger-harness[bot], sin hooks y con los trailers.
const HARNESS = { GIT_AUTHOR_NAME: "diverger-harness[bot]", GIT_AUTHOR_EMAIL: "350234409+diverger-harness[bot]@users.noreply.github.com" };
const CUERPO = `<!-- diverger:task=TA-004;run=c7fbf6d2 -->\nLanzado por @joselcs. Job del worker: https://github.com/${REPO}/actions/runs/900\n`;
const RAMA = "diverger/prestamos/TA-004";

function commitDelHarness(iniciadoPor: string | undefined, coautor = iniciadoPor): void {
  git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
  const persona = PERSONAS[coautor ?? ""];
  const trailers = ["Diverger-Rol: Desarrollador", "Diverger-Modelo: claude-sonnet-5-5", "Diverger-Tarea: TA-004",
    ...(iniciadoPor ? [`Diverger-Iniciado-por: ${iniciadoPor}`] : []),
    ...(coautor && persona ? [`Co-authored-by: ${persona.name ?? coautor} <${String(persona.id)}+${coautor}@users.noreply.github.com>`] : [])];
  commit(`feat: TA-004 Prestar un equipo\n\n${trailers.join("\n")}`, HARNESS);
}

// La descripción la da la API (PR 55), como en el CI; `delEvento` es la del evento, que el script ya no usa con número.
async function comprobarPR(datos: Datos, cuerpo: string | null = CUERPO, rama = RAMA, base = "main",
  autor = "diverger-harness[bot]", delEvento = "Descripción vieja del evento"): Promise<{ codigo: number; errores: string }> {
  const api = await arrancar({ ...datos, prs: datos.prs ?? (cuerpo === null ? {} : { 55: { body: cuerpo } }) });
  servidor = api.servidor;
  try {
    await promisify(execFile)(process.execPath, [SCRIPT, "base..HEAD"], {
      cwd: repo,
      env: { ...process.env, GITHUB_API_URL: api.url, GITHUB_REPOSITORY: REPO, GH_TOKEN: "token-de-prueba", PR_NUMERO: "55", PR_CUERPO: delEvento, PR_AUTOR: autor, PR_RAMA: rama, PR_BASE: base },
    });
    return { codigo: 0, errores: "" };
  } catch (error) {
    const fallo = error as { code: number; stderr: string };
    return { codigo: fallo.code, errores: fallo.stderr };
  }
}

describe.skipIf(!HAY_GIT)("trailer de quien lanzó el harness (EN-OPS-06)", () => {
  const LANZADO_POR_JOSELCS = { ejecuciones: lanzadoPorElBucle("joselcs"), usuarios: PERSONAS };

  it("un commit del harness lanzado por joselcs lleva su trailer y su Co-authored-by noreply, y el CI lo acepta", async () => {
    commitDelHarness("joselcs");
    const mensaje = git(["log", "-1", "--format=%B"]);
    expect(mensaje).toContain("Diverger-Rol: Desarrollador");
    expect(mensaje).toContain("Diverger-Iniciado-por: joselcs");
    expect(mensaje).toContain("Co-authored-by: José Luis Calvo <1234567+joselcs@users.noreply.github.com>");
    expect(await comprobarPR(LANZADO_POR_JOSELCS)).toEqual({ codigo: 0, errores: "" });
  });

  it("el CI falla si un commit del harness no lleva el trailer de quien lo lanzó", async () => {
    commitDelHarness(undefined);
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS);
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta el trailer de quien lanzó el harness (Diverger-Iniciado-por)");
  });

  it("el CI falla si el trailer es de otra persona que la que lanzó la ejecución", async () => {
    commitDelHarness("ana-lopez");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS);
    expect(codigo).toBe(1);
    expect(errores).toContain("El trailer de quien lanzó el harness no coincide con quien lanzó la ejecución");
    expect(errores).toContain("Diverger-Iniciado-por: ana-lopez; la lanzó joselcs");
  });

  it("el CI falla si el Co-authored-by no es el correo noreply de quien lo lanzó", async () => {
    commitDelHarness("joselcs", "ana-lopez");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS);
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta el Co-authored-by de quien lanzó el harness con su correo noreply (1234567+joselcs@users.noreply.github.com)");
  });

  it("el CI falla si la PR del harness no enlaza el job del worker", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, "PR sin enlace");
    expect(codigo).toBe(1);
    expect(errores).toContain("No se puede comprobar quién lanzó la ejecución: la PR no enlaza el job del worker");
  });

  it("el CI falla si el job enlazado es el worker de otra tarea, según GitHub y no según la PR", async () => {
    commitDelHarness("joselcs");
    const ejecuciones = lanzadoPorElBucle("joselcs").map((e) => e.id === 900 ? { ...e, display_title: "diverger-worker TA-005 c7fbf6d2" } : e);
    const { codigo, errores } = await comprobarPR({ ejecuciones, usuarios: PERSONAS });
    expect(codigo).toBe(1);
    expect(errores).toContain("No se puede comprobar quién lanzó la ejecución: La ejecución 900 es del worker de la tarea TA-005, no de la tarea TA-004 de la rama de la PR");
  });

  it("el CI falla si el job enlazado corrió en otra rama que la base de la PR", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, CUERPO, RAMA, "release");
    expect(codigo).toBe(1);
    expect(errores).toContain("La ejecución 900 corrió en la rama main, no en la rama base de la PR (release)");
  });

  it("el CI falla si la PR del harness no sale de la rama de un worker", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, CUERPO, "otra-rama");
    expect(codigo).toBe(1);
    expect(errores).toContain("la rama de la PR (otra-rama) no es la de un worker (diverger/<iniciativa>/<tarea>)");
  });

  it("los commits de personas y de agentes en su sesión no necesitan el trailer ni la API", () => {
    commit("docs: README");
    commit("feat: algo", AGENTE);
    // Sin PR_CUERPO ni API: no hay commits del harness, así que no pregunta a GitHub.
    expect(comprobar()).toEqual({ codigo: 0, errores: "" });
  });

  it("los commits de otras Apps sin trailers de Diverger (Dependabot) no son del harness", () => {
    git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
    commit("build(deps): bump vite", { GIT_AUTHOR_NAME: "dependabot[bot]", GIT_AUTHOR_EMAIL: "49699333+dependabot[bot]@users.noreply.github.com" });
    expect(comprobar()).toEqual({ codigo: 0, errores: "" });
  });

  it("el hook añade quien lanzó el harness y su Co-authored-by sin quitar el del agente", () => {
    commit("feat: algo\n\nCo-Authored-By: Claude <noreply@anthropic.com>", {
      ...AGENTE, DIVERGER_INICIADO_POR: "joselcs", DIVERGER_INICIADO_POR_ID: "1234567", DIVERGER_INICIADO_POR_NOMBRE: "José Luis Calvo",
    });
    const mensaje = git(["log", "-1", "--format=%B"]);
    expect(mensaje).toContain("Diverger-Iniciado-por: joselcs");
    expect(mensaje).toContain("Co-authored-by: José Luis Calvo <1234567+joselcs@users.noreply.github.com>");
    expect(mensaje).toContain("Co-Authored-By: Claude <noreply@anthropic.com>");
  });

  it("el hook falla si hay quien lo lanzó pero no su id de GitHub", () => {
    writeFileSync(join(repo, "fichero.txt"), "x\n");
    git(["add", "fichero.txt"]);
    const r = spawnSync("git", ["commit", "-q", "-m", "feat: x"], {
      cwd: repo, encoding: "utf8", env: { ...process.env, ...AGENTE, DIVERGER_INICIADO_POR: "joselcs" },
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("Falta DIVERGER_INICIADO_POR_ID");
  });
});

// Commits de preparar-nivel-0.yml y ajustes-nivel-0.yml del harness (harness#528): autor diverger-harness[bot],
// con los cuatro trailers, en diverger/reinicio/<número> o diverger/ajustes/<número>. El harness es privado y el
// CI de la aplicación no puede leer sus ejecuciones: no se comparan con una, pero sí con el usuario de GitHub.
const CUERPO_REINICIO = "Deja `diverger-nivel-0` con solo la plantilla. Lanzado por @joselcs. La abre `preparar-nivel-0.yml` del harness: https://github.com/DivergerThinking/Diverger-ExP-Harness/actions/runs/19123456789\n";

function commitDeMantenimiento(trailers: string[] | undefined): void {
  git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
  const lista = trailers ?? [];
  commit(`chore: reinicio de diverger-nivel-0${lista.length ? `\n\n${lista.join("\n")}` : ""}`, HARNESS);
}

function trailersDeMantenimiento(iniciadoPor: string, id = PERSONAS[iniciadoPor]?.id ?? 1): string[] {
  return ["Diverger-Rol: Evaluación", "Diverger-Modelo: ninguno", "Diverger-Tarea: EN-APP-06",
    `Diverger-Iniciado-por: ${iniciadoPor}`, `Co-authored-by: ${iniciadoPor} <${String(id)}+${iniciadoPor}@users.noreply.github.com>`];
}

describe.skipIf(!HAY_GIT)("commits de mantenimiento del kit de evaluación (harness#528)", () => {
  // Sin ejecuciones en la API: si el CI buscara la del worker, fallaría.
  const SIN_EJECUCIONES = { ejecuciones: [], usuarios: PERSONAS };

  it.each(["diverger/reinicio/19123456789", "diverger/ajustes/19123456789"])(
    "en %s, un commit del harness con los cuatro trailers pasa sin buscar la ejecución del worker", async (rama) => {
      commitDeMantenimiento(trailersDeMantenimiento("joselcs"));
      expect(await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, rama)).toEqual({ codigo: 0, errores: "" });
    });

  it("sin trailers, falla", async () => {
    commitDeMantenimiento(undefined);
    const { codigo, errores } = await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, "diverger/reinicio/19123456789");
    expect(codigo).toBe(1);
    for (const falta of ["Falta el trailer de rol", "Falta el trailer de modelo", "Falta el trailer de tarea",
      "Falta el trailer de quien lanzó el harness (Diverger-Iniciado-por)"]) expect(errores).toContain(falta);
  });

  it("falla si Diverger-Iniciado-por es un bot", async () => {
    commitDeMantenimiento(trailersDeMantenimiento("diverger-harness[bot]", 350234409));
    const { codigo, errores } = await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, "diverger/ajustes/19123456789");
    expect(codigo).toBe(1);
    expect(errores).toContain("El trailer de quien lanzó el harness es una GitHub App, no una persona (Diverger-Iniciado-por: diverger-harness[bot])");
  });

  it("falla si el Co-authored-by no es el correo noreply de quien dice Diverger-Iniciado-por, con su id de GitHub", async () => {
    commitDeMantenimiento(trailersDeMantenimiento("joselcs", 999));
    const { codigo, errores } = await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, "diverger/reinicio/19123456789");
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta el Co-authored-by de quien lanzó el harness con su correo noreply (1234567+joselcs@users.noreply.github.com)");
  });

  it("falla si GitHub no conoce a quien dice Diverger-Iniciado-por", async () => {
    commitDeMantenimiento(trailersDeMantenimiento("nadie-conocido"));
    const { codigo, errores } = await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, "diverger/reinicio/19123456789");
    expect(codigo).toBe(1);
    expect(errores).toContain("no se encuentra a nadie-conocido en GitHub");
  });

  it.each(["diverger/reinicio/abc", "diverger/reinicio/123/x", "diverger/ajustes/12a", "diverger/reinicios/123", "otro/diverger/reinicio/123"])(
    "%s no es una rama de mantenimiento: se busca la ejecución del worker", async (rama) => {
      commitDeMantenimiento(trailersDeMantenimiento("joselcs"));
      const { codigo, errores } = await comprobarPR(SIN_EJECUCIONES, CUERPO_REINICIO, rama);
      expect(codigo).toBe(1);
      expect(errores).toContain("No se puede comprobar quién lanzó la ejecución: la PR no enlaza el job del worker");
    });

  it("en la rama de un worker, el commit del harness sigue con la comprobación completa", async () => {
    // Iniciado-por de ana-lopez con su Co-authored-by bien puesto: en una rama de mantenimiento pasaría, pero el
    // worker que enlaza la PR lo lanzó joselcs.
    commitDelHarness("ana-lopez");
    const { codigo, errores } = await comprobarPR({ ejecuciones: lanzadoPorElBucle("joselcs"), usuarios: PERSONAS });
    expect(codigo).toBe(1);
    expect(errores).toContain("Diverger-Iniciado-por: ana-lopez; la lanzó joselcs");
  });

  it("en la rama de un worker, Diverger-Iniciado-por de un bot también falla", async () => {
    commitDelHarness("diverger-harness[bot]");
    const { codigo, errores } = await comprobarPR({ ejecuciones: lanzadoPorElBucle("joselcs"), usuarios: PERSONAS });
    expect(codigo).toBe(1);
    expect(errores).toContain("El trailer de quien lanzó el harness es una GitHub App, no una persona");
  });
});

// La descripción de cada PR del harness dice «Lanzado por @login», con el login de Diverger-Iniciado-por (EN-OPS-07,
// ADR 0047 del harness).
describe.skipIf(!HAY_GIT)("«Lanzado por» en la descripción de la PR del harness (EN-OPS-07)", () => {
  const LANZADO_POR_JOSELCS = { ejecuciones: lanzadoPorElBucle("joselcs"), usuarios: PERSONAS };
  const SOLO_EL_JOB = `Job del worker: https://github.com/${REPO}/actions/runs/900\n`;

  it("la PR del worker que lo dice pasa", async () => {
    commitDelHarness("joselcs");
    expect(await comprobarPR(LANZADO_POR_JOSELCS)).toEqual({ codigo: 0, errores: "" });
  });

  it("la PR del worker sin «Lanzado por» falla y no se puede integrar", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, SOLO_EL_JOB);
    expect(codigo).toBe(1);
    expect(errores.trim()).toBe("Falta “Lanzado por” en la descripción de la PR");
  });

  it.each(["Lanzado por @ana-lopez. ", "Lanzado por @joselcs-x. "])("falla si dice otra persona: %s", async (texto) => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, texto + SOLO_EL_JOB);
    expect(codigo).toBe(1);
    expect(errores).toContain(`“${texto.slice(0, -2)}” no coincide con quien lanzó el harness (Diverger-Iniciado-por: joselcs)`);
  });

  it("«Lanzado por» no distingue mayúsculas en el login, como GitHub", async () => {
    commitDelHarness("joselcs");
    expect(await comprobarPR(LANZADO_POR_JOSELCS, `Lanzado por @JoseLCS. ${SOLO_EL_JOB}`)).toEqual({ codigo: 0, errores: "" });
  });

  it("la PR de mantenimiento del kit de evaluación sin «Lanzado por» falla", async () => {
    commitDeMantenimiento(trailersDeMantenimiento("joselcs"));
    const { codigo, errores } = await comprobarPR({ ejecuciones: [], usuarios: PERSONAS },
      CUERPO_REINICIO.replace("Lanzado por @joselcs. ", ""), "diverger/reinicio/19123456789");
    expect(codigo).toBe(1);
    expect(errores.trim()).toBe("Falta “Lanzado por” en la descripción de la PR");
  });

  it("la PR que abre la identidad del harness falla sin «Lanzado por» aunque no tenga commits suyos", async () => {
    commit("docs: README");
    const { codigo, errores } = await comprobarPR({ ejecuciones: [], usuarios: PERSONAS }, "Sin texto", "otra-rama");
    expect(codigo).toBe(1);
    expect(errores.trim()).toBe("Falta “Lanzado por” en la descripción de la PR");
  });

  it("relanzar el job lee la descripción actual de la API, no la del evento", async () => {
    commitDelHarness("joselcs");
    // Alguien quitó el texto después de abrir la PR: el evento aún lo tiene, la API ya no.
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, SOLO_EL_JOB, RAMA, "main", "diverger-harness[bot]", CUERPO);
    expect(codigo).toBe(1);
    expect(errores.trim()).toBe("Falta “Lanzado por” en la descripción de la PR");
    // Y al revés: se corrigió la descripción y el evento sigue con la vieja.
    expect(await comprobarPR(LANZADO_POR_JOSELCS, CUERPO, RAMA, "main", "diverger-harness[bot]", SOLO_EL_JOB))
      .toEqual({ codigo: 0, errores: "" });
  });

  it("si la API falla un momento al leer la descripción, lo reintenta y la PR pasa (harness#794)", async () => {
    commitDelHarness("joselcs");
    expect(await comprobarPR({ ...LANZADO_POR_JOSELCS, fallos: { [`/repos/${REPO}/pulls/55`]: 1 } }))
      .toEqual({ codigo: 0, errores: "" });
  });

  it("si la API sigue fallando, dice solo que no puede leer la descripción, sin los errores que salen de ahí (harness#794)", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR({ ...LANZADO_POR_JOSELCS, fallos: { [`/repos/${REPO}/pulls/55`]: Infinity } });
    expect(codigo).toBe(1);
    expect(errores).toContain("No se puede leer la descripción de la PR: La API de GitHub responde 503 a repos/");
    expect(errores).not.toContain("Falta “Lanzado por”");
    expect(errores).not.toContain("la PR no enlaza el job del worker");
    expect(errores).toContain("No se puede comprobar quién lanzó la ejecución: no se pudo leer la descripción de la PR");
  });

  it("sin la descripción, los trailers de los commits se siguen comprobando (harness#794)", async () => {
    git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
    commit("feat: TA-004 sin rol\n\nDiverger-Modelo: claude-sonnet-5-5\nDiverger-Tarea: TA-004\nDiverger-Iniciado-por: joselcs", HARNESS);
    const { codigo, errores } = await comprobarPR({ ...LANZADO_POR_JOSELCS, fallos: { [`/repos/${REPO}/pulls/55`]: Infinity } });
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta el trailer de rol (Diverger-Rol)");
  });

  it("si no puede leer la descripción de una PR del harness, falla y dice por qué", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, null);
    expect(codigo).toBe(1);
    expect(errores).toContain("No se puede leer la descripción de la PR: La API de GitHub responde 404 a repos/");
  });

  it("la PR de mantenimiento que dice otra persona falla", async () => {
    commitDeMantenimiento(trailersDeMantenimiento("joselcs"));
    const { codigo, errores } = await comprobarPR({ ejecuciones: [], usuarios: PERSONAS },
      CUERPO_REINICIO.replace("@joselcs", "@ana-lopez"), "diverger/reinicio/19123456789");
    expect(codigo).toBe(1);
    expect(errores).toContain("“Lanzado por @ana-lopez” no coincide con quien lanzó el harness (Diverger-Iniciado-por: joselcs)");
  });

  it("la PR de Dependabot no es del harness y no necesita «Lanzado por» ni la API", async () => {
    git(["config", "core.hooksPath", join(repo, "sin-hooks")]);
    commit("build(deps): bump vite", { GIT_AUTHOR_NAME: "dependabot[bot]", GIT_AUTHOR_EMAIL: "49699333+dependabot[bot]@users.noreply.github.com" });
    expect(await comprobarPR({ ejecuciones: [], usuarios: PERSONAS }, null, "dependabot/npm_and_yarn/vite-7.1.0", "main",
      "dependabot[bot]")).toEqual({ codigo: 0, errores: "" });
  });

  // Con el ci.yml de una plantilla anterior, que pasa PR_CUERPO y no PR_NUMERO (un reinicio a esa plantilla).
  async function sinNumero(cuerpo: string | undefined): Promise<{ codigo: number; errores: string }> {
    const api = await arrancar({ ...LANZADO_POR_JOSELCS, prs: {} });
    servidor = api.servidor;
    const env: Record<string, string | undefined> = { ...process.env, GITHUB_API_URL: api.url, GITHUB_REPOSITORY: REPO,
      GH_TOKEN: "token-de-prueba", PR_AUTOR: "diverger-harness[bot]", PR_RAMA: RAMA, PR_BASE: "main", PR_CUERPO: cuerpo };
    delete env.PR_NUMERO;
    if (cuerpo === undefined) delete env.PR_CUERPO;
    try {
      await promisify(execFile)(process.execPath, [SCRIPT, "base..HEAD"], { cwd: repo, env });
      return { codigo: 0, errores: "" };
    } catch (error) {
      const fallo = error as { code: number; stderr: string };
      return { codigo: fallo.code, errores: fallo.stderr };
    }
  }

  it("sin PR_NUMERO usa PR_CUERPO, como con el ci.yml de una plantilla anterior", async () => {
    commitDelHarness("joselcs");
    expect(await sinNumero(CUERPO)).toEqual({ codigo: 0, errores: "" });
  });

  it("sin PR_NUMERO ni PR_CUERPO, la PR del harness falla", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await sinNumero(undefined);
    expect(codigo).toBe(1);
    expect(errores).toContain("Falta “Lanzado por” en la descripción de la PR");
  });

  it("la PR de una persona no necesita «Lanzado por»", async () => {
    commit("docs: README");
    commit("feat: algo", AGENTE);
    expect(await comprobarPR({ ejecuciones: [], usuarios: PERSONAS }, "Sin texto", "otra-rama", "main", "joselcs"))
      .toEqual({ codigo: 0, errores: "" });
  });
});

describe.skipIf(!HAY_GIT)("PR de las tareas de corrección de la validación de las pantallas (HU-CAL-08 del harness)", () => {
  const LANZADO_POR_JOSELCS = { ejecuciones: lanzadoPorElBucle("joselcs"), usuarios: PERSONAS };
  const CUERPO_CORRECCION = `Tareas de corrección de \`prestamos\`.\n\nLanzado por @joselcs. Bucle: https://github.com/${REPO}/actions/runs/800\n`;

  it("la lanzó quien lanzó el bucle que enlaza, y el CI la acepta desde plan/<iniciativa>-<id del bucle>", async () => {
    commitDelHarness("joselcs");
    expect(await comprobarPR(LANZADO_POR_JOSELCS, CUERPO_CORRECCION, "plan/prestamos-800")).toEqual({ codigo: 0, errores: "" });
  });

  it("el CI falla si el trailer es de otra persona que la que lanzó el bucle", async () => {
    commitDelHarness("ana-lopez");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, CUERPO_CORRECCION, "plan/prestamos-800");
    expect(codigo).toBe(1);
    expect(errores).toContain("Diverger-Iniciado-por: ana-lopez; la lanzó joselcs");
  });

  it("el CI falla si la rama no es la del plan de la iniciativa y la ejecución del bucle", async () => {
    commitDelHarness("joselcs");
    for (const rama of ["plan/otra-800", "plan/prestamos-801", "plan/prestamos"]) {
      const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, CUERPO_CORRECCION, rama);
      expect(codigo, rama).toBe(1);
      expect(errores).toContain(`La rama ${rama} no es la de las correcciones del bucle 800 (plan/prestamos-800)`);
    }
  });

  it("el CI falla si la ejecución enlazada es la de un worker y no la del bucle", async () => {
    commitDelHarness("joselcs");
    const cuerpo = CUERPO_CORRECCION.replace("runs/800", "runs/900");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, cuerpo, "plan/prestamos-900");
    expect(codigo).toBe(1);
    expect(errores).toContain("no es la de un bucle");
  });

  it("fuera de una rama plan/, el enlace al bucle no sirve y se pide el del worker", async () => {
    commitDelHarness("joselcs");
    const { codigo, errores } = await comprobarPR(LANZADO_POR_JOSELCS, CUERPO_CORRECCION, RAMA);
    expect(codigo).toBe(1);
    expect(errores).toContain("la PR no enlaza el job del worker");
  });
});

describe("job trailers del CI", () => {
  const ci = parse(readFileSync(join(RAIZ, ".github", "workflows", "ci.yml"), "utf8")) as {
    jobs: Record<string, { permissions?: Record<string, string>; steps: { uses?: string; with?: Record<string, unknown>; env?: Record<string, string>; run?: string }[] }>;
  };
  const job = ci.jobs.trailers ?? { steps: [] };

  it("usa el script de la rama base, para que una PR no cambie la comprobación que la juzga", () => {
    const checkout = job.steps.find((p) => p.uses?.startsWith("actions/checkout@"));
    expect(checkout?.with).toMatchObject({ ref: "${{ github.event.pull_request.base.sha }}", "fetch-depth": 0 });
    expect(job.steps.some((p) => p.run?.includes('git fetch --quiet origin "refs/pull/$NUMERO/head"'))).toBe(true);
  });

  it("pasa el número, el autor y la rama de la PR y puede leer las ejecuciones y la PR (EN-OPS-06, EN-OPS-07)", () => {
    expect(job.permissions).toEqual({ contents: "read", actions: "read", "pull-requests": "read" });
    const paso = job.steps.find((p) => p.run === 'node scripts/trailers.mjs "$RANGO"');
    expect(paso?.env).toMatchObject({
      GH_TOKEN: "${{ github.token }}",
      PR_NUMERO: "${{ github.event.pull_request.number }}",
      PR_AUTOR: "${{ github.event.pull_request.user.login }}",
      PR_RAMA: "${{ github.head_ref }}",
      PR_BASE: "${{ github.base_ref }}",
    });
    // La descripción del evento no: un «Re-run» repetiría la de entonces.
    expect(paso?.env?.PR_CUERPO).toBeUndefined();
  });
});
