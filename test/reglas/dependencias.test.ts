// Las dependencias de una aplicación en mantenimiento (harness#1100, ADR 0100 del harness): Dependabot propone las
// actualizaciones, dependencias.yml avisa en una issue cuando el CI de una de sus PR falla, y la auditoría avisa de una excepción que caduca pronto.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { actualizacionDeTitulo, avisar, avisosPorPaquete, cuerpoCiRoto, cuerpoEstado, desactualizadas, principal,
  salto, TITULO_CI, TITULO_ESTADO } from "../../scripts/dependencias.mjs";
import { DIAS_DE_AVISO, porCaducar } from "../../scripts/auditar-dependencias.mjs";

const RAIZ = join(import.meta.dirname, "..", "..");
const leer = (ruta: string): string => readFileSync(join(RAIZ, ruta), "utf8");
const MOTIVO = "Solo llega a herramientas de desarrollo y no hay versión corregida.";

interface Llamada { argumentos: string[] }

/** Un gh de mentira: devuelve las issues abiertas que se le den y apunta lo que se le pide. */
function ghFalso(abiertas: { number: number; title: string }[] = []): { gh: (a: string[]) => string; llamadas: Llamada[] } {
  const llamadas: Llamada[] = [];
  const gh = (argumentos: string[]): string => {
    llamadas.push({ argumentos });
    if (argumentos[1] === "list") return JSON.stringify(abiertas);
    if (argumentos[1] === "create") return "https://github.com/acme/app/issues/42\n";
    return "";
  };
  return { gh, llamadas };
}

describe("dependabot.yml", () => {
  it("propone cada semana las actualizaciones de npm y de GitHub Actions", () => {
    const config = parse(leer(".github/dependabot.yml")) as {
      version: number; updates: { "package-ecosystem": string; directory: string; schedule: { interval: string } }[];
    };
    expect(config.version).toBe(2);
    expect(config.updates.map((u) => u["package-ecosystem"]).sort()).toEqual(["github-actions", "npm"]);
    for (const u of config.updates) {
      expect(u.directory).toBe("/");
      expect(u.schedule.interval).toBe("weekly");
    }
  });
});

describe("dependencias.yml", () => {
  const workflow = parse(leer(".github/workflows/dependencias.yml")) as {
    on: Record<string, unknown>; permissions: Record<string, string>;
    jobs: Record<string, { if: string; permissions: Record<string, string>; steps: { run?: string; env?: Record<string, string> }[] }>;
  };

  it("se lanza al terminar el CI y cada semana, con permisos de solo lectura salvo las issues", () => {
    expect(workflow.on.workflow_run).toEqual({ workflows: ["ci"], types: ["completed"] });
    expect(workflow.on.schedule).toBeDefined();
    expect(workflow.permissions).toEqual({ contents: "read" });
    for (const [id, job] of Object.entries(workflow.jobs)) {
      expect(job.permissions).toEqual({ contents: "read", issues: "write", ...(id === "estado" ? { "pull-requests": "read" } : {}) });
    }
  });

  it("solo avisa del CI cuando falla en una PR de Dependabot", () => {
    const condicion = workflow.jobs["ci-de-dependabot"]?.if ?? "";
    expect(condicion).toContain("github.event.workflow_run.conclusion == 'failure'");
    expect(condicion).toContain("github.event.workflow_run.actor.login == 'dependabot[bot]'");
    expect(condicion).toContain("github.event.workflow_run.event == 'pull_request'");
  });

  it("lo que viene de la ejecución llega por env, nunca interpolado en run", () => {
    for (const job of Object.values(workflow.jobs)) {
      for (const paso of job.steps) {
        expect(paso.run ?? "").not.toMatch(/\$\{\{/);
      }
    }
    const paso = workflow.jobs["ci-de-dependabot"]?.steps.find((s) => s.run === "node scripts/dependencias.mjs ci-roto");
    expect(paso?.env?.RAMA).toBe("${{ github.event.workflow_run.head_branch }}");
  });
});

describe("el aviso en una issue", () => {
  it("abre la issue si no hay ninguna abierta con ese título", () => {
    const { gh, llamadas } = ghFalso([{ number: 7, title: "Otra issue" }]);
    expect(avisar({ titulo: TITULO_CI, cuerpo: "texto", gh })).toEqual({ issue: 42, nueva: true });
    expect(llamadas.at(-1)?.argumentos).toEqual(["issue", "create", "--title", TITULO_CI, "--body", "texto"]);
  });

  it("la alimenta con un comentario si ya está abierta, en lugar de abrir otra", () => {
    const { gh, llamadas } = ghFalso([{ number: 12, title: TITULO_CI }]);
    expect(avisar({ titulo: TITULO_CI, cuerpo: "otro fallo", gh })).toEqual({ issue: 12, nueva: false });
    expect(llamadas.at(-1)?.argumentos).toEqual(["issue", "comment", "12", "--body", "otro fallo"]);
    expect(llamadas.some((l) => l.argumentos[1] === "create")).toBe(false);
  });

  it("el CI roto de una PR de Dependabot dice qué PR y qué ejecución", () => {
    const { gh, llamadas } = ghFalso();
    principal("ci-roto", { gh, entorno: { PRS: JSON.stringify([{ number: 3 }]), RAMA: "dependabot/npm_and_yarn/menores-1",
      EJECUCION: "https://github.com/acme/app/actions/runs/9" } });
    const cuerpo = llamadas.at(-1)?.argumentos.at(-1) ?? "";
    expect(cuerpo).toContain("#3");
    expect(cuerpo).toContain("https://github.com/acme/app/actions/runs/9");
  });

  it("sin número de PR, nombra la rama, sin dejar que cierre el bloque de código", () => {
    expect(cuerpoCiRoto({ prs: [], rama: "dependabot/npm/x", ejecucion: "e" })).toContain("`dependabot/npm/x`");
  });
});

describe("una excepción que caduca pronto", () => {
  it(`se avisa ${DIAS_DE_AVISO} días antes`, () => {
    const fichero = (caduca: string) => ({ excepciones: [{ aviso: "GHSA-fc5q-39xc-vjpf", paquete: "picomatch", motivo: MOTIVO, caduca }] });
    expect(porCaducar(fichero("2027-02-01"), "2026-12-20")).toEqual([]);
    expect(porCaducar(fichero("2027-01-03"), "2026-12-20")).toHaveLength(1);
  });
});

// harness#1466: una actualización que se cierra sin integrar queda como tarea, y cada semana se escribe lo que está
// por debajo de su versión con todos los avisos.
const AUDITORIA = JSON.stringify({
  vulnerabilities: {
    parse5: { severity: "high", via: [{ severity: "high", title: "Denegación de servicio", url: "https://github.com/advisories/GHSA-x" }] },
    jsdom: { severity: "high", via: ["parse5"] },
    tar: { severity: "low", via: [{ severity: "low", title: "Ruta fuera", url: "https://github.com/advisories/GHSA-y" }] },
  },
});

describe("las actualizaciones aplazadas", () => {
  const workflow = parse(leer(".github/workflows/dependencias.yml")) as {
    on: Record<string, unknown>;
    jobs: Record<string, { if: string; steps: { run?: string; env?: Record<string, string>; with?: Record<string, unknown> }[] }>;
  };
  const dependabot = parse(leer(".github/dependabot.yml")) as {
    updates: { "package-ecosystem": string; ignore?: { "dependency-name": string; "update-types": string[] }[] }[];
  };

  // harness#1487: GitHub no permite pull_request_target por defecto en los repositorios públicos, y el run ni arranca.
  it("ningún workflow usa pull_request_target", () => {
    const carpeta = join(RAIZ, ".github", "workflows");
    for (const fichero of readdirSync(carpeta)) {
      const { on } = parse(readFileSync(join(carpeta, fichero), "utf8")) as { on: unknown };
      expect(JSON.stringify(on), fichero).not.toContain("pull_request_target");
    }
  });

  it("las busca la revisión de cada lunes, antes de escribir el estado, que las enlaza", () => {
    const job = workflow.jobs["estado"] as unknown as { permissions: Record<string, string>; steps: { run?: string }[] };
    const ordenes = job.steps.map((s) => s.run ?? "");
    expect(ordenes.indexOf("node scripts/dependencias.mjs aplazadas")).toBeGreaterThan(-1);
    expect(ordenes.indexOf("node scripts/dependencias.mjs aplazadas")).toBeLessThan(ordenes.indexOf("node scripts/dependencias.mjs estado"));
    expect(job.permissions["pull-requests"]).toBe("read");
  });

  it("Dependabot no propone versiones mayores de @types/node, que siguen a la de Node", () => {
    const npm = dependabot.updates.find((u) => u["package-ecosystem"] === "npm");
    expect(npm?.ignore).toContainEqual({ "dependency-name": "@types/node", "update-types": ["version-update:semver-major"] });
  });

  // harness#1523: una aplicación recién creada recibía una PR de TypeScript 7 que npm no puede instalar, y su issue.
  it("Dependabot no propone versiones mayores de TypeScript, y sí las menores y los parches", () => {
    const npm = dependabot.updates.find((u) => u["package-ecosystem"] === "npm");
    expect(npm?.ignore?.filter((i) => i["dependency-name"] === "typescript")).toEqual([
      { "dependency-name": "typescript", "update-types": ["version-update:semver-major"] }]);
  });

  it("lee el paquete y las versiones del título de la PR", () => {
    expect(actualizacionDeTitulo("chore(deps): bump typescript from 5.9.3 to 7.1.2")).toEqual(
      { paquete: "typescript", desde: "5.9.3", hasta: "7.1.2" });
    expect(actualizacionDeTitulo("chore(deps): bump the menores group with 13 updates")).toBeNull();
    expect(salto("5.9.3", "7.1.2")).toBe("mayor");
    expect(salto("5.9.3", "5.10.0")).toBe("menor");
    expect(salto("5.9.3", "5.9.4")).toBe("parche");
  });

  interface Pr { number: number; title: string; url: string; closedAt: string; mergedAt: string | null }
  const pr = (cambios: Partial<Pr> = {}): Pr => ({ number: 135, title: "chore(deps): bump parse5 from 8.0.1 to 9.0.0",
    url: "https://github.com/acme/app/pull/135", closedAt: "2026-12-21T22:39:19Z", mergedAt: null, ...cambios });

  /** Pasa la búsqueda con un gh de mentira y devuelve las órdenes de crear una issue. */
  function buscar({ prs = [pr()], tareas = [], cierra = "ana", sinEtiqueta = false }: { prs?: Pr[];
    tareas?: { number: number; title: string; body: string; state: string }[]; cierra?: string; sinEtiqueta?: boolean } = {}) {
    const creadas: string[][] = [];
    const resultado = principal("aplazadas", { entorno: { AUDITORIA_HOY: "2026-12-28", REPOSITORIO: "acme/app" }, auditar: () => AUDITORIA,
      gh: (a) => {
        if (a[0] === "pr") return JSON.stringify(prs);
        if (a[0] === "api") return JSON.stringify([[{ event: "labeled", actor: { login: "dependabot[bot]" } }, { event: "closed", actor: { login: cierra } }]]);
        if (a[1] === "list") return JSON.stringify(tareas);
        if (sinEtiqueta && a.includes("--label")) throw new Error("could not add label: 'dependencies' not found");
        creadas.push(a);
        return "https://github.com/acme/app/issues/7\n";
      } });
    return { resultado, creadas };
  }

  it("abre la tarea con sus apartados fijos y los avisos de la versión actual", () => {
    const { resultado, creadas } = buscar();
    expect(resultado.abiertas).toEqual([7]);
    const crear = creadas[0] ?? [];
    expect(crear[crear.indexOf("--title") + 1]).toBe("Actualización aplazada: parse5 8.0.1 → 9.0.0");
    expect(crear[crear.indexOf("--label") + 1]).toBe("dependencies");
    const cuerpo = crear[crear.indexOf("--body") + 1] ?? "";
    for (const apartado of ["## Qué está por debajo", "## Por qué se aplaza", "## Valoración", "## Cuándo se retoma", "## Cómo se cierra"]) {
      expect(cuerpo).toContain(apartado);
    }
    expect(cuerpo).toContain("salto mayor");
    expect(cuerpo).toContain("alta: Denegación de servicio (https://github.com/advisories/GHSA-x)");
    expect(cuerpo).toContain("@ana");
  });

  it("no la abre si se integró, si la cerró Dependabot o si se cerró hace más de 30 días", () => {
    expect(buscar({ prs: [pr({ mergedAt: "2026-12-21T22:39:19Z" })] }).creadas).toEqual([]);
    expect(buscar({ cierra: "dependabot[bot]" }).creadas).toEqual([]);
    expect(buscar({ prs: [pr({ closedAt: "2026-11-20T10:00:00Z" })] }).creadas).toEqual([]);
  });

  it("no la repite cada semana, tampoco si la tarea la escribió una persona o ya se cerró", () => {
    const tarea = (title: string, body: string, state: string) => ({ tareas: [{ number: 3, title, body, state }] });
    expect(buscar(tarea("Actualización aplazada: parse5 8.0.1 → 9.0.0", "", "CLOSED")).creadas).toEqual([]);
    expect(buscar(tarea("Actualización aplazada: Parse5 8 → 9", "", "OPEN")).creadas).toEqual([]);
    expect(buscar(tarea("Actualización aplazada: el analizador de HTML", `Viene de la PR #${pr().number}.`, "CLOSED")).creadas).toEqual([]);
    // Otra versión del mismo paquete, con la tarea anterior ya cerrada, sí es una tarea nueva.
    expect(buscar(tarea("Actualización aplazada: parse5 7.0.0 → 8.0.0", `PR #${pr().number}0`, "CLOSED")).creadas).toHaveLength(1);
  });

  it("dos PR del mismo paquete cerradas en la misma semana dejan una sola tarea", () => {
    expect(buscar({ prs: [pr(), pr({ number: 140, title: "chore(deps): bump parse5 from 8.0.1 to 9.1.0" })] }).creadas).toHaveLength(1);
  });

  it("sin la etiqueta en el repositorio, abre la tarea igual", () => {
    expect(buscar({ sinEtiqueta: true }).resultado.abiertas).toEqual([7]);
  });

  it("el título de la PR no rompe el texto ni llega a la orden fuera de su argumento", () => {
    const { creadas } = buscar({ prs: [pr({ title: "bump `x` from 1|2\n## Inyección to 3" })] });
    expect(creadas[0]?.join(" ")).not.toContain("\n## Inyección");
  });
});

describe("el estado de las dependencias", () => {
  const filas = desactualizadas({
    typescript: { current: "5.9.3", wanted: "5.9.3", latest: "7.1.2" },
    eslint: { current: "10.13.0", wanted: "10.17.0", latest: "10.17.0" },
  });

  it("ordena lo que está por debajo y dice el salto", () => {
    expect(filas.map((f) => [f.paquete, f.salto])).toEqual([["eslint", "menor"], ["typescript", "mayor"]]);
  });

  it("lista cada paquete con su peor aviso y su tarea, y todos los avisos de cualquier gravedad", () => {
    const avisos = avisosPorPaquete(JSON.parse(AUDITORIA));
    const texto = cuerpoEstado({ hoy: "2026-12-28", filas, avisos,
      aplazadas: [{ number: 8, title: "Actualización aplazada: typescript 5.9.3 → 7.1.2" },
        { number: 9, title: "Actualización aplazada: Node 22 y @types/node 22 → 24 o posterior" }] });
    expect(texto).toContain("| `typescript` | 5.9.3 | 5.9.3 | 7.1.2 | mayor |  | #8 |");
    expect(texto).toContain("| `tar` | baja | [Ruta fuera](https://github.com/advisories/GHSA-y) |  |");
    expect(texto).toContain("| `jsdom` | alta | por una dependencia suya |  |");
    expect(texto).toContain("- #9 Actualización aplazada: Node 22");
    expect(texto).toContain("Informa y no bloquea");
  });

  it("reescribe la issue fija si ya está abierta, en lugar de abrir otra", () => {
    const llamadas: string[][] = [];
    const gh = (a: string[]): string => {
      llamadas.push(a);
      if (a[1] === "list") return JSON.stringify([{ number: 50, title: TITULO_ESTADO }]);
      return "";
    };
    const r = principal("estado", { entorno: { AUDITORIA_HOY: "2026-12-28" }, gh, auditar: () => AUDITORIA,
      anticuadas: () => JSON.stringify({ eslint: { current: "10.13.0", wanted: "10.17.0", latest: "10.17.0" } }) });
    expect(r).toEqual({ issue: 50, nueva: false });
    const editar = llamadas.find((a) => a[1] === "edit") ?? [];
    expect(editar[2]).toBe("50");
    expect(editar[editar.indexOf("--body") + 1]).toContain("`eslint`");
  });

  it("si npm no da un resultado, lo dice en la issue en lugar de darlo todo por al día", () => {
    const { gh, llamadas } = ghFalso();
    principal("estado", { entorno: { AUDITORIA_HOY: "2026-12-28" }, gh, auditar: () => "no es json", anticuadas: () => "tampoco" });
    const crear = llamadas.find((l) => l.argumentos[1] === "create")?.argumentos ?? [];
    expect(crear[crear.indexOf("--body") + 1]).toContain("npm audit no ha dado un resultado");
  });
});
