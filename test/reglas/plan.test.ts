// La PR del plan de una iniciativa (harness#711): la forma de diverger-plan.yml, que la abre con la identidad del
// harness cuando launch_unattended lo lanza en la rama base con la rama plan/<iniciativa> (harness#1153) y lanza el
// bucle al integrarse, y el paso que decide si lo lanza,
// ejecutado con un gh de mentira.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";

const RAIZ = join(import.meta.dirname, "..", "..");
const TEXTO = readFileSync(join(RAIZ, ".github", "workflows", "diverger-plan.yml"), "utf8");
const BUCLE = parse(readFileSync(join(RAIZ, ".github", "workflows", "diverger-bucle.yml"), "utf8")) as {
  on: { workflow_dispatch: { inputs: Record<string, { required: boolean; type: string }> } };
};

interface Paso {
  name?: string;
  id?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, string | boolean>;
}
interface Job { if: string; permissions: Record<string, string>; env: Record<string, string>; steps: Paso[] }

const WF = parse(TEXTO) as {
  on: { push?: { branches: string[] }; workflow_dispatch: { inputs: Record<string, { required: boolean }> }; pull_request: { types: string[] } };
  permissions: Record<string, string>;
  jobs: Record<string, Job>;
};
const VACIO: Job = { if: "", permissions: {}, env: {}, steps: [] };
const ABRIR = WF.jobs.abrir ?? VACIO;
const LANZAR = WF.jobs.lanzar ?? VACIO;

describe("forma de diverger-plan.yml", () => {
  it("abre la PR lanzado en la rama base con la rama como entrada, nunca con un push, y lanza con la PR integrada", () => {
    // Con un push, GitHub ejecutaría el workflow de la rama subida, con la clave de la App (harness#1153).
    expect(WF.on.push).toBeUndefined();
    expect(WF.on.workflow_dispatch.inputs.rama?.required).toBe(true);
    expect(WF.on.pull_request.types).toEqual(["closed"]);
    expect(ABRIR.if).toBe("github.event_name == 'workflow_dispatch'");
    expect(ABRIR.env.RAMA).toBe("${{ inputs.rama }}");
    expect(TEXTO).toContain('[ "$LANZADO_EN" = "$BASE" ]');
    expect(LANZAR.if).toContain("github.event.pull_request.merged == true");
    expect(LANZAR.if).toContain("github.event.pull_request.head.repo.full_name == github.repository");
    expect(LANZAR.if).toContain("startsWith(github.event.pull_request.head.ref, 'plan/')");
  });

  it("sin permisos en el workflow; el job que lanza solo escribe en Actions", () => {
    expect(WF.permissions).toEqual({});
    expect(ABRIR.permissions).toEqual({});
    expect(LANZAR.permissions).toEqual({ actions: "write", contents: "read", "pull-requests": "read" });
  });

  it("no ejecuta nada de la rama: sin checkout, y lo que llega de fuera va en variables y se comprueba", () => {
    for (const job of [ABRIR, LANZAR]) {
      expect(job.steps.some((p) => p.uses?.startsWith("actions/checkout@"))).toBe(false);
      for (const p of job.steps) expect(p.run ?? "").not.toMatch(/\$\{\{/);
    }
    expect(ABRIR.steps[0]?.run).toContain('[[ "$RAMA" == diverger-setup || "$RAMA" =~ ^plan/[a-z0-9]+(-[a-z0-9]+)*$ ]]');
    expect(ABRIR.steps[0]?.run).toContain('"$SUBIDA_POR" =~ ^[A-Za-z0-9][A-Za-z0-9-]{0,38}$');
  });

  it("la PR la abre la identidad del harness, con un token que solo escribe contenido y PR de este repositorio", () => {
    const token = ABRIR.steps.find((p) => p.uses?.startsWith("actions/create-github-app-token@"));
    expect(token?.uses).toMatch(/@[0-9a-f]{40}$/);
    expect(token?.with).toMatchObject({ repositories: "${{ github.event.repository.name }}",
      "permission-contents": "write", "permission-pull-requests": "write" });
    expect(Object.keys(token?.with ?? {}).filter((k) => k.startsWith("permission-")).sort())
      .toEqual(["permission-contents", "permission-pull-requests"]);
    const abrir = ABRIR.steps.at(-1);
    expect(abrir?.env).toEqual({ GH_TOKEN: "${{ steps.token.outputs.token }}" });
    // La descripción dice quién lo lanzó: la comprobación trailers lo pide en toda PR de la identidad del harness.
    expect(abrir?.run).toContain('echo "Lanzado por @$SUBIDA_POR."');
    expect(abrir?.run).toContain("--auto --merge --delete-branch");
  });

  it("el bucle admite las entradas con quien subió el plan y con el identificador de la ejecución", () => {
    expect(BUCLE.on.workflow_dispatch.inputs["lanzado-por"]).toMatchObject({ required: false, type: "string" });
    expect(BUCLE.on.workflow_dispatch.inputs.ejecucion).toMatchObject({ required: false, type: "string" });
  });
});

// El job que abre la PR, con un gh de mentira que apunta lo que se le pide y la descripción de la PR (harness#1526).
const GH_ABRIR = `#!/usr/bin/env bash
echo "$*" >> "$GH_PEDIDO"
case "$1 $2" in
  "pr list") echo "$GH_ABIERTA" ;;
  "pr create") cp "$RUNNER_TEMP/pr.md" "$RUNNER_TEMP/descripcion"; echo "https://github.com/DivergerThinking/app-de-prueba/pull/7" ;;
  "pr merge") : ;;
  *) echo "gh inesperado: $*" >&2; exit 2 ;;
esac
`;

describe.skipIf(process.platform === "win32")("abrir la PR con la identidad del harness", () => {
  let carpeta = "";
  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), "diverger-abrir-"));
    writeFileSync(join(carpeta, "gh"), GH_ABRIR);
    chmodSync(join(carpeta, "gh"), 0o755);
  });
  afterEach(() => {
    rmSync(carpeta, { recursive: true, force: true });
  });

  function paso(numero: number, rama: string, abierta = ""): { codigo: number | null; pedido: string; descripcion: string } {
    const r = spawnSync("bash", ["-c", ABRIR.steps.at(numero)?.run ?? "exit 9"], { encoding: "utf8", env: {
      PATH: `${carpeta}:${process.env.PATH ?? ""}`, RUNNER_TEMP: carpeta, GITHUB_STEP_SUMMARY: join(carpeta, "resumen"),
      GITHUB_REPOSITORY: "DivergerThinking/app-de-prueba", GH_PEDIDO: join(carpeta, "pedido"), GH_ABIERTA: abierta,
      RAMA: rama, BASE: "main", LANZADO_EN: "main", SUBIDA_POR: "joselcs" } });
    const leer = (nombre: string): string => existsSync(join(carpeta, nombre)) ? readFileSync(join(carpeta, nombre), "utf8") : "";
    return { codigo: r.status, pedido: leer("pedido"), descripcion: leer("descripcion") };
  }

  it("admite la rama del plan y la del setup, y ninguna otra", () => {
    for (const rama of ["plan/prestamos", "plan/prestamos-2", "diverger-setup"]) expect(paso(0, rama).codigo, rama).toBe(0);
    for (const rama of ["diverger-setup-2", "x/diverger-setup", "diverger-setup; id", "main", "plan/"]) {
      expect(paso(0, rama).codigo, rama).toBe(1);
    }
  });

  it("la PR del setup dice quién lo lanzó y se queda sin auto-merge: la integra una persona", () => {
    const { codigo, pedido, descripcion } = paso(-1, "diverger-setup");
    expect(codigo).toBe(0);
    expect(pedido).toContain("--head diverger-setup --title chore: setup de Diverger");
    expect(pedido).not.toContain("pr merge");
    expect(descripcion).toContain("`/diverger:setup`");
    expect(descripcion).toContain("\nLanzado por @joselcs.\n");
  });

  it("la PR del plan sigue activando el auto-merge", () => {
    const { codigo, pedido, descripcion } = paso(-1, "plan/prestamos");
    expect(codigo).toBe(0);
    expect(pedido).toContain("--title chore: plan de la iniciativa «prestamos»");
    expect(pedido).toContain("pr merge https://github.com/DivergerThinking/app-de-prueba/pull/7");
    expect(descripcion).toContain("Lanzado por @joselcs.");
  });

  it("con la PR ya abierta, no abre otra", () => {
    const { codigo, pedido } = paso(-1, "diverger-setup", "https://github.com/DivergerThinking/app-de-prueba/pull/3");
    expect(codigo).toBe(0);
    expect(pedido).not.toContain("pr create");
  });
});

// El paso de lanzar, con un gh de mentira que responde lo que dicen las variables GH_* y apunta lo que se lanza.
const GH = `#!/usr/bin/env bash
case "$1 $2" in
  "api --paginate") printf '%s\\n' "$GH_COMMITS" ;;
  "api repos/"*) [ "$GH_TAREAS" = "si" ] && echo 3 || exit 1 ;;
  "run list") echo "\${GH_EN_MARCHA:-0}" ;;
  "workflow run") echo "$*" >> "$GH_LANZADOS" ;;
  *) echo "gh inesperado: $*" >&2; exit 2 ;;
esac
`;

describe.skipIf(process.platform === "win32")("lanzar el bucle al integrarse la PR del plan", () => {
  let carpeta = "";
  const COMMIT = "chore: plan de la iniciativa «prestamos»\n\nDiverger-Rol: Planificación\nDiverger-Modelo: varios\n"
    + "Diverger-Tarea: plan\nDiverger-Iniciado-por: joselcs\nDiverger-Lanzar: prestamos";

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), "diverger-plan-"));
    writeFileSync(join(carpeta, "gh"), GH);
    chmodSync(join(carpeta, "gh"), 0o755);
  });
  afterEach(() => {
    rmSync(carpeta, { recursive: true, force: true });
  });

  function lanzar(entorno: Record<string, string>): { codigo: number | null; resumen: string; lanzados: string; errores: string } {
    const r = spawnSync("bash", ["-c", LANZAR.steps.at(-1)?.run ?? "exit 9"], { encoding: "utf8", env: {
      PATH: `${carpeta}:${process.env.PATH ?? ""}`, RUNNER_TEMP: carpeta, GITHUB_STEP_SUMMARY: join(carpeta, "resumen"),
      GITHUB_REPOSITORY: "DivergerThinking/app-de-prueba", GH_LANZADOS: join(carpeta, "lanzados"),
      RAMA: "plan/prestamos", BASE: "main", NUMERO: "5", GH_COMMITS: COMMIT, GH_TAREAS: "si", ...entorno } });
    const leer = (nombre: string): string => existsSync(join(carpeta, nombre)) ? readFileSync(join(carpeta, nombre), "utf8") : "";
    return { codigo: r.status, resumen: leer("resumen"), lanzados: leer("lanzados"), errores: r.stdout + r.stderr };
  }

  it("lanza el bucle de la iniciativa del trailer en la rama base, con quien subió el plan", () => {
    const r = lanzar({});
    expect(r.errores).not.toContain("::error::");
    expect(r.codigo).toBe(0);
    expect(r.lanzados.trim()).toBe("workflow run diverger-bucle.yml -R DivergerThinking/app-de-prueba --ref main "
      + "-f initiative=prestamos -f lanzado-por=joselcs");
    expect(r.resumen).toContain("Bucle de prestamos lanzado en main al integrarse la PR #5 del plan.");
  });

  it("lanza el bucle con el identificador de la ejecución de la sesión, si el plan lo trae (harness#1137)", () => {
    // diverger-nivel-1, 25/11/2026: el bucle llegó con EJECUCION vacía y firmó con ac8add6a, no con e3c7bd33.
    const r = lanzar({ GH_COMMITS: `${COMMIT}\nDiverger-Ejecucion: e3c7bd33` });
    expect(r.codigo).toBe(0);
    expect(r.lanzados.trim()).toBe("workflow run diverger-bucle.yml -R DivergerThinking/app-de-prueba --ref main "
      + "-f initiative=prestamos -f lanzado-por=joselcs -f ejecucion=e3c7bd33");
  });

  it("lanza el bucle con el perfil de modelos que eligió quien lanzó la ejecución (HU-GP-04 del harness)", () => {
    const r = lanzar({ GH_COMMITS: `${COMMIT}\nDiverger-Perfil: haiku` });
    expect(r.codigo).toBe(0);
    expect(r.lanzados.trim()).toBe("workflow run diverger-bucle.yml -R DivergerThinking/app-de-prueba --ref main "
      + "-f initiative=prestamos -f lanzado-por=joselcs -f perfil=haiku");
  });

  it("sin perfil, el bucle no lleva ninguno", () => {
    expect(lanzar({}).lanzados).not.toContain("perfil=");
  });

  it("con dos perfiles distintos, no lanza nada", () => {
    const r = lanzar({ GH_COMMITS: `${COMMIT}\nDiverger-Perfil: haiku\nDiverger-Perfil: opus` });
    expect(r.codigo).toBe(1);
    expect(r.lanzados).toBe("");
    expect(r.errores).toContain("más de un perfil de modelos");
  });

  it("sin un identificador válido y único, lanza sin él y el bucle pone el suyo", () => {
    for (const extra of ["Diverger-Ejecucion: no-vale", "Diverger-Ejecucion: e3c7bd33\nDiverger-Ejecucion: ac8add6a"]) {
      const r = lanzar({ GH_COMMITS: `${COMMIT}\n${extra}` });
      expect(r.codigo).toBe(0);
      expect(r.lanzados).not.toContain("ejecucion=");
    }
  });

  it("vale la rama con el sufijo que da el núcleo cuando la del plan ya existía", () => {
    expect(lanzar({ RAMA: "plan/prestamos-2" }).lanzados).toContain("initiative=prestamos ");
  });

  it("no lanza nada si el plan no lo pidió: una rama plan/ subida a mano", () => {
    const r = lanzar({ GH_COMMITS: "chore: plan corregido a mano" });
    expect(r.codigo).toBe(0);
    expect(r.lanzados).toBe("");
    expect(r.resumen).toContain("no pidió lanzar la construcción");
  });

  it("no lanza nada si el bucle de la iniciativa ya está en marcha, o si la iniciativa no tiene tareas en la rama base", () => {
    const enMarcha = lanzar({ GH_EN_MARCHA: "1" });
    expect([enMarcha.codigo, enMarcha.lanzados]).toEqual([0, ""]);
    expect(enMarcha.resumen).toContain("ya está en marcha");
    const sinTareas = lanzar({ GH_TAREAS: "no" });
    expect([sinTareas.codigo, sinTareas.lanzados]).toEqual([0, ""]);
    expect(sinTareas.resumen).toContain("no tiene tareas en main");
  });

  it("falla sin lanzar si el trailer pide otra iniciativa que la de la rama, o más de una", () => {
    const otra = lanzar({ RAMA: "plan/devoluciones" });
    expect([otra.codigo, otra.lanzados]).toEqual([1, ""]);
    expect(otra.errores).toContain("no es la del plan de la iniciativa prestamos");
    const dos = lanzar({ GH_COMMITS: `${COMMIT}\nDiverger-Lanzar: devoluciones` });
    expect([dos.codigo, dos.lanzados]).toEqual([1, ""]);
    expect(dos.errores).toContain("más de una iniciativa");
  });
});
