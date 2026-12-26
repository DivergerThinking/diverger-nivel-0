// Las dependencias de una aplicación en mantenimiento (harness#1100, ADR 0100 del harness): Dependabot propone las
// actualizaciones, dependencias.yml avisa en una issue cuando el CI de una de sus PR falla o cuando la auditoría
// semanal encuentra algo, y la auditoría avisa de una excepción que caduca pronto.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { actualizacionDeTitulo, avisar, avisosPorPaquete, cuerpoAuditoria, cuerpoCiRoto, cuerpoEstado, desactualizadas, principal,
  salto, TITULO_AUDITORIA, TITULO_CI, TITULO_ESTADO } from "../../scripts/dependencias.mjs";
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
    for (const job of Object.values(workflow.jobs)) {
      expect(job.permissions).toEqual({ contents: "read", issues: "write" });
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
    principal("ci-roto", { gh, entorno: { PRS: JSON.stringify([{ number: 31 }]), RAMA: "dependabot/npm_and_yarn/menores-1",
      EJECUCION: "https://github.com/acme/app/actions/runs/9" } });
    const cuerpo = llamadas.at(-1)?.argumentos.at(-1) ?? "";
    expect(cuerpo).toContain("#31");
    expect(cuerpo).toContain("https://github.com/acme/app/actions/runs/9");
  });

  it("sin número de PR, nombra la rama, sin dejar que cierre el bloque de código", () => {
    expect(cuerpoCiRoto({ prs: [], rama: "dependabot/npm/x", ejecucion: "e" })).toContain("`dependabot/npm/x`");
  });
});

describe("la revisión semanal", () => {
  const limpia = JSON.stringify({ auditReportVersion: 2, vulnerabilities: {}, metadata: {} });
  const conExcepcion = (caduca: string) => JSON.stringify({ excepciones: [
    { aviso: "GHSA-fc5q-39xc-vjpf", paquete: "picomatch", motivo: MOTIVO, caduca }] });

  it("sin nada que avisar, no abre ninguna issue", () => {
    const { gh, llamadas } = ghFalso();
    const r = principal("auditoria", { gh, auditar: () => limpia, leer: () => JSON.stringify({ excepciones: [] }),
      entorno: { AUDITORIA_HOY: "2026-12-20" } });
    expect(r).toEqual({ issue: null, nueva: false });
    expect(llamadas).toEqual([]);
  });

  it(`una excepción que caduca en ${DIAS_DE_AVISO} días o menos abre la issue antes de poner el CI en rojo`, () => {
    const { gh, llamadas } = ghFalso();
    principal("auditoria", { gh, auditar: () => limpia, leer: () => conExcepcion("2026-12-30"),
      entorno: { AUDITORIA_HOY: "2026-12-20" } });
    expect(llamadas.at(-1)?.argumentos.slice(0, 4)).toEqual(["issue", "create", "--title", TITULO_AUDITORIA]);
    expect(llamadas.at(-1)?.argumentos.at(-1)).toContain("caduca el 2026-12-30");
  });

  it("una excepción que caduca más tarde no avisa", () => {
    expect(porCaducar(JSON.parse(conExcepcion("2027-02-01")), "2026-12-20")).toEqual([]);
    expect(porCaducar(JSON.parse(conExcepcion("2027-01-03")), "2026-12-20")).toHaveLength(1);
  });

  it("un aviso alto sin excepción, que pondría el CI en rojo, también abre la issue", () => {
    const grave = JSON.stringify({ auditReportVersion: 2, metadata: {}, vulnerabilities: { tar: { name: "tar", severity: "high",
      via: [{ name: "tar", title: "Fallo de tar", url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc", severity: "high" }] } } });
    const { gh, llamadas } = ghFalso();
    principal("auditoria", { gh, auditar: () => grave, leer: () => JSON.stringify({ excepciones: [] }),
      entorno: { AUDITORIA_HOY: "2026-12-20" } });
    expect(llamadas.at(-1)?.argumentos.at(-1)).toContain("GHSA-aaaa-bbbb-cccc");
  });

  it("una auditoría que no se ha podido hacer avisa, en lugar de darse por limpia", () => {
    expect(cuerpoAuditoria({ errores: ["No se ha podido auditar"], porCaducar: [], hoy: "2026-12-20" })).toContain("No se ha podido auditar");
    const { gh, llamadas } = ghFalso();
    principal("auditoria", { gh, auditar: () => JSON.stringify({ error: { summary: "sin red" } }), entorno: { AUDITORIA_HOY: "2026-12-20" } });
    expect(llamadas.at(-1)?.argumentos.at(-1)).toContain("sin red");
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

  it("solo cuando una persona cierra sin integrar una PR de Dependabot, con el código de la rama por defecto", () => {
    expect(workflow.on.pull_request_target).toEqual({ types: ["closed"] });
    const job = workflow.jobs["aplazada"];
    expect(job?.if).toContain("github.event.pull_request.merged == false");
    expect(job?.if).toContain("github.event.pull_request.user.login == 'dependabot[bot]'");
    // Dependabot cierra las suyas cuando otra las sustituye: eso no es un aplazamiento.
    expect(job?.if).toContain("github.event.sender.login != 'dependabot[bot]'");
    for (const paso of job?.steps ?? []) {
      expect(paso.with?.ref).toBeUndefined();
      expect(paso.run ?? "").not.toContain("${{");
    }
  });

  it("Dependabot no propone versiones mayores de @types/node, que siguen a la de Node", () => {
    const npm = dependabot.updates.find((u) => u["package-ecosystem"] === "npm");
    expect(npm?.ignore).toContainEqual({ "dependency-name": "@types/node", "update-types": ["version-update:semver-major"] });
  });

  it("lee el paquete y las versiones del título de la PR", () => {
    expect(actualizacionDeTitulo("chore(deps): bump typescript from 5.9.3 to 7.1.2")).toEqual(
      { paquete: "typescript", desde: "5.9.3", hasta: "7.1.2" });
    expect(actualizacionDeTitulo("chore(deps): bump the menores group with 13 updates")).toBeNull();
    expect(salto("5.9.3", "7.1.2")).toBe("mayor");
    expect(salto("5.9.3", "5.10.0")).toBe("menor");
    expect(salto("5.9.3", "5.9.4")).toBe("parche");
  });

  it("abre la tarea con sus apartados fijos y los avisos de la versión actual", () => {
    const { gh, llamadas } = ghFalso();
    principal("aplazada", {
      entorno: { PR: "135", TITULO: "chore(deps): bump parse5 from 8.0.1 to 9.0.0", URL: "https://github.com/acme/app/pull/135", QUIEN: "ana" },
      gh, auditar: () => AUDITORIA,
    });
    const crear = llamadas.find((l) => l.argumentos[1] === "create")?.argumentos ?? [];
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

  it("sin la etiqueta en el repositorio, abre la tarea igual", () => {
    const llamadas: string[][] = [];
    const gh = (a: string[]): string => {
      llamadas.push(a);
      if (a[1] === "list") return "[]";
      if (a.includes("--label")) throw new Error("could not add label: 'dependencies' not found");
      return "https://github.com/acme/app/issues/7\n";
    };
    const r = principal("aplazada", { entorno: { PR: "9", TITULO: "chore(deps): bump x from 1.0.0 to 2.0.0" }, gh, auditar: () => "{}" });
    expect(r).toEqual({ issue: 7, nueva: true });
    expect(llamadas.filter((a) => a[1] === "create")).toHaveLength(2);
  });

  it("el título de la PR no rompe el texto ni llega a la orden fuera de su argumento", () => {
    const cuerpo = principal("aplazada", {
      entorno: { PR: "1", TITULO: "bump `x` from 1|2\n## Inyección to 3" }, gh: ghFalso().gh, auditar: () => "{}",
    });
    expect(cuerpo.nueva).toBe(true);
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
      aplazadas: [{ number: 139, title: "Actualización aplazada: typescript 5.9.3 → 7.1.2" },
        { number: 140, title: "Actualización aplazada: Node 22 y @types/node 22 → 24 o posterior" }] });
    expect(texto).toContain("| `typescript` | 5.9.3 | 5.9.3 | 7.1.2 | mayor |  | #139 |");
    expect(texto).toContain("| `tar` | baja | [Ruta fuera](https://github.com/advisories/GHSA-y) |  |");
    expect(texto).toContain("| `jsdom` | alta | por una dependencia suya |  |");
    expect(texto).toContain("- #140 Actualización aplazada: Node 22");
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
