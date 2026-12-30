// Validación de las pantallas al terminar el bucle y sus rondas de corrección (HU-CAL-08 del harness, ADR 0093): los jobs
// staging y recorrido-<n> de diverger-bucle.yml, el workflow reutilizable diverger-recorrido.yml y su script,
// .github/diverger/recorrido.sh, con un gh, un git y unos programas del harness de mentira. Las pruebas del script se
// saltan donde no hay bash o jq (en el CI sí están).
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";

const RAIZ = join(import.meta.dirname, "..", "..");
const SCRIPT = join(RAIZ, ".github", "diverger", "recorrido.sh");
const TEXTO_SCRIPT = readFileSync(SCRIPT, "utf8");

interface Paso { name?: string; id?: string; uses?: string; if?: string; run?: string; env?: Record<string, string>;
  with?: Record<string, unknown>; "continue-on-error"?: boolean; "working-directory"?: string }
interface Job { needs?: string | string[]; if?: string; uses?: string; with?: Record<string, unknown>; secrets?: unknown;
  permissions?: Record<string, string>; environment?: unknown; outputs?: Record<string, string>;
  env?: Record<string, string>; steps?: Paso[] }

const leer = (nombre: string) => readFileSync(join(RAIZ, ".github", "workflows", nombre), "utf8");
const RECORRIDO = parse(leer("diverger-recorrido.yml")) as { on: Record<string, unknown>; permissions: unknown;
  jobs: Record<string, Job> };
const BUCLE = parse(leer("diverger-bucle.yml")) as { jobs: Record<string, Job> };
const JOBS = RECORRIDO.jobs;
const pasos = (job: string): Paso[] => JOBS[job]?.steps ?? [];
const paso = (job: string, nombre: string): Paso => {
  const p = pasos(job).find((x) => x.name === nombre || x.id === nombre);
  if (!p) throw new Error(`Falta el paso «${nombre}» del job ${job}`);
  return p;
};
const ENTORNO_APP = { name: "diverger-app", deployment: false };

describe("la validación de las pantallas en diverger-bucle.yml", () => {
  it("solo empieza si el bucle paró con «done»: el paso Bucle solo acaba bien entonces", () => {
    const bucle = BUCLE.jobs.bucle;
    expect(bucle?.outputs).toEqual({ estado: "${{ steps.estado.outcome }}", terminado: "${{ steps.bucle.outcome }}" });
    expect(bucle?.steps?.find((p) => p.name === "Bucle")?.id).toBe("bucle");
    const staging = BUCLE.jobs.staging;
    expect(staging?.needs).toBe("bucle");
    expect(staging?.if).toBe("always() && needs.bucle.outputs.terminado == 'success'");
  });

  it("espera el despliegue sin modelo, con el GITHUB_TOKEN del job que lee despliegues y relanza el CI (harness#1359)", () => {
    const staging = BUCLE.jobs.staging ?? {};
    expect(staging.permissions).toEqual({ contents: "read", deployments: "read", actions: "write" });
    expect(staging.environment).toBeUndefined();
    const esperar = staging.steps?.find((p) => p.id === "staging");
    expect(esperar?.run).toBe("bash .github/diverger/recorrido.sh staging");
    expect(esperar?.env).toEqual({ GH_TOKEN: "${{ github.token }}", CUENTA_VALIDACION: "${{ vars.GCP_VALIDATION_SA }}",
      CUENTA_EMPLEADO: "${{ vars.GCP_VALIDATION_EMPLEADO_SA }}", CI_FALLO: "${{ runner.temp }}/ci/fallo-ci.json" });
    expect(JSON.stringify(staging)).not.toMatch(/claude|ANTHROPIC|secrets\./i);
    expect(staging.outputs).toEqual({ url: "${{ steps.staging.outputs.url }}", sha: "${{ steps.staging.outputs.sha }}",
      ci: "${{ steps.staging.outputs.ci }}" });
    // Si el CI sigue fallando, sus jobs y su log van a un artefacto, nunca al repositorio.
    const subida = staging.steps?.find((p) => p.uses?.startsWith("actions/upload-artifact@"));
    expect(subida?.if).toBe("steps.staging.outputs.ci == 'fallido'");
    expect(subida?.with).toMatchObject({ name: "diverger-ci-${{ inputs.initiative }}" });
  });

  it("un solo intento, con el workflow reutilizable: el recorrido sale sin modelo y no se reescribe (harness#1342)", () => {
    const job = BUCLE.jobs["recorrido-1"] ?? {};
    expect(job.uses).toBe("./.github/workflows/diverger-recorrido.yml");
    expect(job.secrets).toBe("inherit");
    expect(job.with).toEqual({ initiative: "${{ inputs.initiative }}", intento: "1",
      url: "${{ needs.staging.outputs.url }}", sha: "${{ needs.staging.outputs.sha }}", ci: "${{ needs.staging.outputs.ci }}" });
    expect(job.permissions).toEqual({ contents: "read", actions: "read", "id-token": "write" });
    expect(job.if).toBe("always() && (needs.staging.outputs.url != '' || needs.staging.outputs.ci == 'fallido')");
    expect(job.with).toMatchObject({ ci: "${{ needs.staging.outputs.ci }}" });
    expect(Object.keys(BUCLE.jobs).filter((j) => j.startsWith("recorrido-"))).toEqual(["recorrido-1"]);
    expect(JSON.stringify(BUCLE)).not.toContain("recorrer-otra-vez");
  });
});

describe("diverger-recorrido.yml", () => {
  it("solo se llama desde otro workflow, con un solo intento cada vez, y da la decisión", () => {
    expect(Object.keys(RECORRIDO.on)).toEqual(["workflow_call"]);
    expect(RECORRIDO.permissions).toEqual({ contents: "read" });
    expect(Object.keys(JOBS)).toEqual(["escribir", "recorrer", "diagnosticar", "decidir"]);
    const llamada = RECORRIDO.on.workflow_call as { outputs: Record<string, { value: string }> };
    expect(llamada.outputs.siguiente?.value).toBe("${{ jobs.decidir.outputs.siguiente }}");
  });

  it("valida las entradas antes de usarlas y nunca las pega en un script", () => {
    for (const job of Object.keys(JOBS)) {
      expect(pasos(job)[0]?.name, job).toBe("Validar las entradas");
      expect(pasos(job)[0]?.run, job).toContain('[[ "$INICIATIVA" =~ ^[a-z0-9][a-z0-9-]{0,63}$ ]]');
      for (const p of pasos(job)) expect(p.run ?? "", `${job}/${p.name ?? p.uses}`).not.toContain("${{");
    }
  });

  it("todos los jobs van en el environment diverger-app, el único con la clave de la App, y descargan el harness sin credenciales", () => {
    for (const job of Object.keys(JOBS)) {
      expect(JOBS[job]?.environment, job).toEqual(ENTORNO_APP);
      const nucleo = pasos(job).find((p) => p.with?.repository === "${{ github.repository_owner }}/Diverger-ExP-Harness");
      expect(nucleo?.with, job).toMatchObject({ token: "${{ steps.token-nucleo.outputs.token }}", "persist-credentials": false });
      expect(paso(job, "token-nucleo").with).toMatchObject({ repositories: "Diverger-ExP-Harness", "permission-contents": "read" });
      for (const p of pasos(job).filter((x) => x.uses?.startsWith("actions/checkout@"))) {
        expect(p.with?.["persist-credentials"], `${job}/checkout`).toBe(false);
      }
    }
  });

  it("solo el job recorrer pide tokens a GCP, de las dos cuentas de validación, y no ejecuta ningún modelo", () => {
    const conIdToken = Object.keys(JOBS).filter((j) => JOBS[j]?.permissions?.["id-token"]);
    expect(conIdToken).toEqual(["recorrer"]);
    expect(JOBS.recorrer?.permissions).toEqual({ contents: "read", "id-token": "write" });
    const auth = pasos("recorrer").filter((p) => p.uses?.startsWith("google-github-actions/auth@"));
    expect(auth.map((p) => p.with?.service_account)).toEqual(["${{ vars.GCP_VALIDATION_SA }}", "${{ vars.GCP_VALIDATION_EMPLEADO_SA }}"]);
    for (const p of auth) {
      expect(p.with).toMatchObject({ token_format: "id_token", id_token_include_email: true, create_credentials_file: false,
        id_token_audience: "${{ steps.audiencia.outputs.cliente }}" });
    }
    expect(JSON.stringify(JOBS.recorrer)).not.toMatch(/claude|ANTHROPIC/i);
    // La URL se comprueba antes de pedir ningún token: solo Cloud Run de este proyecto.
    expect(pasos("recorrer")[0]?.run).toContain("RUN_HASH");
    expect(paso("recorrer", "Recorrer las pantallas").env).toEqual({
      DIVERGER_ID_TOKEN_IT: "${{ steps.auth-it.outputs.id_token }}",
      DIVERGER_ID_TOKEN_EMPLEADO: "${{ steps.auth-empleado.outputs.id_token }}" });
  });

  it("la clave de Anthropic solo está en el paso del diagnóstico, sin token de GitHub ni de GCP", () => {
    const conClave = Object.entries(JOBS).flatMap(([job, j]) => (j.steps ?? [])
      .filter((p) => JSON.stringify(p).includes("ANTHROPIC_API_KEY")).map((p) => `${job}/${p.name}`));
    expect(conClave).toEqual(["diagnosticar/Diagnosticar"]);
    expect(JOBS.diagnosticar?.permissions).toEqual({ contents: "read" });
    const p = paso("diagnosticar", "Diagnosticar");
    expect(p.run).toBe("bash .github/diverger/recorrido.sh diagnosticar");
    expect(Object.keys(p.env ?? {}).sort()).toEqual(["ANTHROPIC_API_KEY", "BASH_ENV", "CLAUDE_BIN",
      "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "ENV"]);
    // El script quita los tokens y fija el PATH antes de lanzar el agente.
    expect(TEXTO_SCRIPT).toContain('export PATH="$CLAUDE_BIN:$node_bin:/usr/bin:/bin"');
    expect(TEXTO_SCRIPT).toMatch(/unset GH_TOKEN GITHUB_TOKEN ACTIONS_ID_TOKEN_REQUEST_TOKEN ACTIONS_ID_TOKEN_REQUEST_URL ACTIONS_RUNTIME_TOKEN/);
  });

  it("el recorrido se genera sin ningún modelo: el job escribir no instala Claude Code ni tiene la clave (harness#1342)", () => {
    expect(JSON.stringify(JOBS.escribir)).not.toMatch(/claude|ANTHROPIC/i);
    expect(JOBS.escribir?.permissions).toEqual({ contents: "read" });
    expect(paso("escribir", "Generar el recorrido").run).toBe("bash .github/diverger/recorrido.sh escribir");
    expect(paso("escribir", "Plan de pruebas").if).toBeUndefined();
  });

  it("el recorrido sale de spec/ y el plan del commit que sirve staging, y el diagnóstico ve ese mismo código", () => {
    for (const job of ["escribir", "diagnosticar"]) {
      const app = pasos(job).find((p) => p.with?.path === "aplicacion");
      expect(app?.with, job).toMatchObject({ ref: "${{ inputs.sha }}", "persist-credentials": false });
    }
  });

  it("la decisión no ejecuta ningún modelo y solo pide el token de escritura de la App para abrir la PR de las correcciones", () => {
    expect(JSON.stringify(JOBS.decidir)).not.toMatch(/claude|ANTHROPIC/i);
    expect(JOBS.decidir?.permissions).toEqual({ contents: "read", actions: "read" });
    const escritura = paso("decidir", "token");
    expect(escritura.if).toBe("steps.decidir.outputs.siguiente == 'corregir'");
    expect(escritura.with).toMatchObject({ "permission-contents": "write", "permission-pull-requests": "write",
      repositories: "${{ github.event.repository.name }}" });
    const nombres = pasos("decidir").map((p) => p.id ?? p.name ?? "");
    expect(nombres.indexOf("decidir")).toBeLessThan(nombres.indexOf("token"));
    expect(paso("decidir", "lanzador").run).toContain('node scripts/lanzador.mjs --bucle "$GITHUB_RUN_ID" "$INICIATIVA"');
    expect(paso("decidir", "Abrir la PR de las correcciones").run).toBe("bash .github/diverger/recorrido.sh corregir");
    // El run.json vuelve al artefacto del bucle de esta ejecución, que es el que recupera el siguiente lanzamiento.
    const subida = pasos("decidir").find((p) => p.uses?.startsWith("actions/upload-artifact@")
      && p.with?.name === "diverger-bucle-${{ inputs.initiative }}");
    expect(subida?.with).toMatchObject({ overwrite: true });
    expect(subida?.if).toBe("steps.decidir.outcome == 'success'");
  });

  it("el recorrido y su resultado solo van a artefactos, nunca al repositorio", () => {
    expect(TEXTO_SCRIPT).toContain('git add -- "${ficheros[@]}"');
    expect(TEXTO_SCRIPT).toContain("tasks/COR-R[0-9]+-[A-Za-z0-9._-]+\\.json$");
    expect(TEXTO_SCRIPT.match(/git add/g)).toHaveLength(1);
  });
});

// Solo en Linux, donde corre el script: en Windows, el bash del PATH puede ser el de WSL (harness#1501).
const HAY_JQ = process.platform !== "win32" && spawnSync("bash", ["-c", "command -v jq"]).status === 0;

describe.skipIf(!HAY_JQ)("recorrido.sh", () => {
  let dir = "";
  let bin = "";
  let datos = "";

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "recorrido-"));
    bin = join(dir, "bin");
    datos = join(dir, "datos");
    mkdirSync(bin);
    mkdirSync(datos);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function ejecutable(ruta: string, texto: string): void {
    writeFileSync(ruta, texto);
    chmodSync(ruta, 0o755);
  }

  function lanzar(modo: string, entorno: Record<string, string>) {
    const resumen = join(dir, "resumen.md");
    const salidas = join(dir, "salidas.txt");
    writeFileSync(resumen, "");
    writeFileSync(salidas, "");
    const r = spawnSync("bash", [SCRIPT, modo], {
      cwd: dir, encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}`, DATOS: datos, GITHUB_STEP_SUMMARY: resumen,
        GITHUB_OUTPUT: salidas, GITHUB_REPOSITORY: "DivergerThinking/app", GITHUB_REF_NAME: "main",
        GITHUB_SERVER_URL: "https://github.com", GH_TOKEN: "token-de-prueba", ...entorno },
    });
    return { codigo: r.status, salida: r.stdout + r.stderr, resumen: readFileSync(resumen, "utf8"),
      salidas: readFileSync(salidas, "utf8") };
  }

  describe("staging", () => {
    const SHA = "a".repeat(40);
    // gh de mentira: el último commit de main, los despliegues de staging y el estado de cada uno, de ficheros.
    function gh(): void {
      ejecutable(join(bin, "gh"), `#!/usr/bin/env bash
if [ "$1 $2" = "run rerun" ]; then echo "$*" >> "$DATOS/relanzados"; [ -f "$DATOS/rerun-falla" ] && exit 1; exit 0; fi
shift; url="$1"; filtro="."; [ "$2" = --jq ] && filtro="$3"
case "$url" in
  *"/actions/jobs/"*"/logs") cat "$DATOS/log.txt"; exit 0 ;;
  *"/actions/workflows/ci.yml/runs"*) n=$(cat "$DATOS/vueltas-ci" 2>/dev/null || echo 0); echo $((n + 1)) > "$DATOS/vueltas-ci"; fichero="ci-$((n + 1)).json"; [ -f "$DATOS/$fichero" ] || fichero=ci.json; [ -f "$DATOS/$fichero" ] || exit 1 ;;
  *"/actions/runs/"*"/jobs"*) fichero=jobs.json ;;
  *"/commits/main") fichero=commit.json ;;
  *"/commits/"*) fichero=commit.json ;;
  *"/deployments?environment=staging&per_page=1") fichero=todos.json ;;
  *"/deployments?environment=staging&sha="*) fichero=despliegues.json ;;
  *"/deployments/7/statuses"*) n=$(cat "$DATOS/vueltas" 2>/dev/null || echo 0); echo $((n + 1)) > "$DATOS/vueltas"; fichero="estado-$((n + 1)).json"; [ -f "$DATOS/$fichero" ] || fichero=estado.json ;;
  *) echo "URL inesperada: $url" >&2; exit 1 ;;
esac
jq -r "$filtro" "$DATOS/$fichero"
`);
      writeFileSync(join(datos, "commit.json"), JSON.stringify({ sha: SHA,
        commit: { message: "Merge pull request #5 from o/diverger/demo/TA-012\n\nÚltima tarea" } }));
      writeFileSync(join(datos, "todos.json"), JSON.stringify([{ id: 6 }]));
      writeFileSync(join(datos, "despliegues.json"), JSON.stringify([{ id: 7 }]));
    }
    const CUENTAS = { CUENTA_VALIDACION: "v@p.iam.gserviceaccount.com", CUENTA_EMPLEADO: "e@p.iam.gserviceaccount.com", ESPERA_S: "0" };

    it("da la URL y el sha cuando staging sirve el último commit de la rama base", () => {
      gh();
      writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "success", environment_url: "https://app-123.europe-west1.run.app/" }]));
      const r = lanzar("staging", CUENTAS);
      expect(r.codigo, r.salida).toBe(0);
      expect(r.salidas).toBe(`sha=${SHA}\nurl=https://app-123.europe-west1.run.app\n`);
    });

    it("espera mientras el despliegue está en curso", () => {
      gh();
      writeFileSync(join(datos, "estado-1.json"), JSON.stringify([{ state: "in_progress" }]));
      writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "success", environment_url: "https://app-123.europe-west1.run.app" }]));
      const r = lanzar("staging", CUENTAS);
      expect(r.codigo, r.salida).toBe(0);
      expect(r.salida).toContain(`Esperando el despliegue de ${SHA} en staging (in_progress)`);
      expect(r.salidas).toContain("url=https://app-123.europe-west1.run.app");
    });

    it("sin recorrer, y sin fallar, si el despliegue falla, no llega a tiempo o faltan las cuentas", () => {
      gh();
      writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "failure" }]));
      let r = lanzar("staging", CUENTAS);
      expect(r.codigo).toBe(0);
      expect(r.salidas).toBe("");
      expect(r.resumen).toContain(`el despliegue de \`${SHA}\` en staging ha fallado`);
      writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "pending" }]));
      rmSync(join(datos, "vueltas"), { force: true });
      r = lanzar("staging", { ...CUENTAS, TOPE_S: "0" });
      expect(r.codigo).toBe(0);
      expect(r.salidas).toBe("");
      expect(r.resumen).toContain(`staging no sirve \`${SHA}\``);
      r = lanzar("staging", { ESPERA_S: "0" });
      expect(r.codigo).toBe(0);
      expect(r.salidas).toBe("");
      expect(r.resumen).toContain(".\\infra\\titular.ps1 validacion");
    });

    it("sin recorrer si el repositorio no despliega en staging, y falla si GitHub no responde", () => {
      gh();
      writeFileSync(join(datos, "todos.json"), "[]");
      let r = lanzar("staging", CUENTAS);
      expect(r.codigo).toBe(0);
      expect(r.resumen).toContain("no ha desplegado nunca en staging");
      rmSync(join(datos, "todos.json"));
      r = lanzar("staging", CUENTAS);
      expect(r.codigo).toBe(1);
    });

    describe("el CI del último commit (harness#1359)", () => {
      const FALLA = (intento: number) => ({ workflow_runs: [{ id: 900, status: "completed", conclusion: "failure", run_attempt: intento }] });
      const EN_CURSO = { workflow_runs: [{ id: 900, status: "in_progress", conclusion: null, run_attempt: 2 }] };
      const VERDE = { workflow_runs: [{ id: 900, status: "completed", conclusion: "success", run_attempt: 1 }] };
      const SIRVE = [{ state: "success", environment_url: "https://app-123.europe-west1.run.app" }];
      const ci = (n: number, datosCi: unknown) => { writeFileSync(join(datos, `ci-${String(n)}.json`), JSON.stringify(datosCi)); };
      const fallo = () => JSON.parse(readFileSync(join(dir, "ci", "fallo-ci.json"), "utf8")) as {
        sha: string; url: string; mensaje: string; jobs: { nombre: string; log: string }[] };
      const CON_FALLO = { ...CUENTAS, CI_FALLO: join(dir, "ci", "fallo-ci.json") };

      beforeEach(() => {
        gh();
        writeFileSync(join(datos, "jobs.json"), JSON.stringify({ jobs: [
          { id: 31, name: "tests", conclusion: "failure" }, { id: 32, name: "lint", conclusion: "success" }] }));
        writeFileSync(join(datos, "log.txt"), "2026-12-12T19:50:01Z FAIL web/x/Lista.test.tsx > enseña las filas\nError: no está\n");
      });

      it("falla, se relanza, vuelve a fallar: pide la tarea de reparación sin esperar al tope", () => {
        writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "pending" }]));
        ci(1, FALLA(1));
        ci(2, EN_CURSO);
        writeFileSync(join(datos, "ci.json"), JSON.stringify(FALLA(2)));
        const r = lanzar("staging", CON_FALLO);
        expect(r.codigo, r.salida).toBe(0);
        // Un solo relanzado, de los jobs fallidos.
        expect(readFileSync(join(datos, "relanzados"), "utf8")).toBe("run rerun 900 --failed -R DivergerThinking/app\n");
        expect(r.salidas).toBe(`sha=${SHA}\nci=fallido\n`);
        expect(r.resumen).toContain("vuelve a fallar al relanzarlo (tests)");
        expect(r.resumen).toContain("Se pide una tarea de reparación del CI.");
        const datosFallo = fallo();
        expect(datosFallo).toMatchObject({ sha: SHA, url: "https://github.com/DivergerThinking/app/actions/runs/900" });
        expect(datosFallo.mensaje).toContain("diverger/demo/TA-012");
        expect(datosFallo.jobs).toEqual([{ nombre: "tests", log: expect.stringContaining("FAIL web/x/Lista.test.tsx") as unknown }]);
      });

      it("falla y el relanzado sale en verde: sigue esperando el despliegue", () => {
        writeFileSync(join(datos, "estado-1.json"), JSON.stringify([{ state: "pending" }]));
        writeFileSync(join(datos, "estado-2.json"), JSON.stringify([{ state: "pending" }]));
        writeFileSync(join(datos, "estado.json"), JSON.stringify(SIRVE));
        ci(1, FALLA(1));
        writeFileSync(join(datos, "ci.json"), JSON.stringify({ workflow_runs: [{ id: 900, status: "completed", conclusion: "success", run_attempt: 2 }] }));
        const r = lanzar("staging", CON_FALLO);
        expect(r.codigo, r.salida).toBe(0);
        expect(readFileSync(join(datos, "relanzados"), "utf8").trim().split("\n")).toHaveLength(1);
        expect(r.salidas).toBe(`sha=${SHA}\nurl=https://app-123.europe-west1.run.app\n`);
        expect(existsSync(join(dir, "ci", "fallo-ci.json"))).toBe(false);
      });

      it("con el CI en verde, o sin CI, nada cambia", () => {
        writeFileSync(join(datos, "estado-1.json"), JSON.stringify([{ state: "in_progress" }]));
        writeFileSync(join(datos, "estado.json"), JSON.stringify(SIRVE));
        writeFileSync(join(datos, "ci.json"), JSON.stringify(VERDE));
        let r = lanzar("staging", CON_FALLO);
        expect(r.codigo, r.salida).toBe(0);
        expect(r.salidas).toBe(`sha=${SHA}\nurl=https://app-123.europe-west1.run.app\n`);
        rmSync(join(datos, "ci.json"));
        rmSync(join(datos, "vueltas"));
        r = lanzar("staging", CON_FALLO);
        expect(r.codigo, r.salida).toBe(0);
        expect(r.salidas).toBe(`sha=${SHA}\nurl=https://app-123.europe-west1.run.app\n`);
        expect(existsSync(join(datos, "relanzados"))).toBe(false);
      });

      it("si no se puede relanzar, pide la reparación en vez de esperar al tope", () => {
        writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "pending" }]));
        writeFileSync(join(datos, "ci.json"), JSON.stringify(FALLA(1)));
        writeFileSync(join(datos, "rerun-falla"), "");
        const r = lanzar("staging", CON_FALLO);
        expect(r.codigo, r.salida).toBe(0);
        expect(r.salidas).toContain("ci=fallido");
      });
    });

    it("no da una URL que no es la de una aplicación", () => {
      gh();
      writeFileSync(join(datos, "estado.json"), JSON.stringify([{ state: "success", environment_url: "https://x.run.app/$(id)" }]));
      const r = lanzar("staging", CUENTAS);
      expect(r.codigo).toBe(1);
      expect(r.salidas).toBe("");
    });
  });

  describe("pasos con un agente", () => {
    let nucleo = "";
    let trabajo = "";
    let claude = "";

    beforeEach(() => {
      nucleo = join(dir, "nucleo");
      trabajo = join(dir, "trabajo");
      claude = join(dir, "claude-bin");
      mkdirSync(join(nucleo, "plugins", "diverger-quality", "recorrido"), { recursive: true });
      mkdirSync(join(trabajo, "suite"), { recursive: true });
      mkdirSync(claude);
      ejecutable(join(claude, "claude"), "#!/usr/bin/env bash\nexit 0\n");
    });

    // Un generar-recorrido.mjs de mentira: apunta sus argumentos y si veía algún token.
    function generar(): void {
      writeFileSync(join(nucleo, "plugins", "diverger-quality", "recorrido", "generar-recorrido.mjs"), `
import { appendFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const salida = args[args.indexOf("--salida") + 1];
const tokens = ["GH_TOKEN", "GITHUB_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_RUNTIME_TOKEN"].filter((t) => process.env[t]);
appendFileSync(process.env.DATOS + "/llamadas.jsonl", JSON.stringify({ args, tokens, path: process.env.PATH }) + "\\n");
writeFileSync(salida + "/generacion.json", JSON.stringify({ estado: "generado", costeUsd: 0 }));
writeFileSync(salida + "/recorrido.mjs", "export const x = 1;\\n");
`);
    }
    const llamadas = () => readFileSync(join(datos, "llamadas.jsonl"), "utf8").trim().split("\n")
      .map((l) => JSON.parse(l) as { args: string[]; tokens: string[]; path: string });
    const entorno = () => ({ APLICACION: join(dir, "aplicacion"), NUCLEO: nucleo, TRABAJO: trabajo, CLAUDE_BIN: claude,
      ANTHROPIC_API_KEY: "clave", GITHUB_TOKEN: "t", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "t", ACTIONS_RUNTIME_TOKEN: "t" });

    it("genera el recorrido sin modelo desde el plan, sin ninguna clave, y no cuesta nada", () => {
      generar();
      const r = lanzar("escribir", { ...entorno(), ANTHROPIC_API_KEY: "" });
      expect(r.codigo, r.salida).toBe(0);
      const [llamada] = llamadas();
      expect(llamada?.args).toEqual(["--proyecto", join(dir, "aplicacion"), "--plan", `${trabajo}/suite/plan-pruebas.json`,
        "--salida", `${trabajo}/suite`]);
      expect(llamadas()).toHaveLength(1);
      expect(readFileSync(join(trabajo, "suite", "coste-escritura.txt"), "utf8").trim()).toBe("0");
    });

    it("si el generador no termina, el paso falla con su motivo", () => {
      writeFileSync(join(nucleo, "plugins", "diverger-quality", "recorrido", "generar-recorrido.mjs"), "process.exit(2);\n");
      const r = lanzar("escribir", entorno());
      expect(r.codigo).toBe(1);
      expect(r.salida).toContain("No se ha podido generar el recorrido");
    });

    it("sin recorrido, el diagnóstico da el motivo de generacion.json", () => {
      writeFileSync(join(trabajo, "suite", "generacion.json"), JSON.stringify({ estado: "fallo-del-harness",
        motivo: "Fallo del harness: el plan de pruebas no trae el contrato de pantallas de cada comprobación, así que no hay recorrido." }));
      const d = lanzar("diagnosticar", entorno());
      expect(d.codigo).toBe(0);
      expect(JSON.parse(readFileSync(join(trabajo, "diagnostico", "diagnostico.json"), "utf8"))).toEqual({ disponible: false,
        motivo: "Fallo del harness: el plan de pruebas no trae el contrato de pantallas de cada comprobación, así que no hay recorrido." });
    });

    it("el diagnóstico no está disponible sin resultado del recorrido, y si lo hay lanza diagnostico.mjs sin tokens", () => {
      writeFileSync(join(trabajo, "suite", "recorrido.mjs"), "export const x = 1;\n");
      let r = lanzar("diagnosticar", entorno());
      expect(r.codigo).toBe(0);
      expect(JSON.parse(readFileSync(join(trabajo, "diagnostico", "diagnostico.json"), "utf8")))
        .toEqual({ disponible: false, motivo: "no hay resultado del recorrido" });
      mkdirSync(join(trabajo, "resultado"));
      writeFileSync(join(trabajo, "resultado", "resultado.json"), "{}");
      writeFileSync(join(nucleo, "plugins", "diverger-quality", "recorrido", "diagnostico.mjs"), `
import { writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const tokens = ["GH_TOKEN", "GITHUB_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"].filter((t) => process.env[t]);
writeFileSync(args[args.indexOf("--salida") + 1], JSON.stringify({ disponible: true, diagnosticos: [], tokens, args }));
`);
      r = lanzar("diagnosticar", entorno());
      expect(r.codigo, r.salida).toBe(0);
      const diagnostico = JSON.parse(readFileSync(join(trabajo, "diagnostico", "diagnostico.json"), "utf8")) as { tokens: string[]; args: string[] };
      expect(diagnostico.tokens).toEqual([]);
      expect(diagnostico.args).toContain("--codigo");
    });
  });

  describe("recorrer", () => {
    function recorrerFalso(codigo: number, escribe: boolean): string {
      const carpeta = join(dir, "recorrido-quality");
      mkdirSync(carpeta, { recursive: true });
      writeFileSync(join(carpeta, "recorrer.mjs"), `
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
appendFileSync(process.env.DATOS + "/recorrer.jsonl", JSON.stringify(args) + "\\n");
if (${String(escribe)}) writeFileSync(args[args.indexOf("--resultado") + 1], "{}");
process.exit(${String(codigo)});
`);
      return carpeta;
    }
    const entorno = (recorrido: string) => ({ TRABAJO: join(dir, "trabajo"), URL: "https://app-123.europe-west1.run.app",
      SHA: "b".repeat(40), INTENTO: "2", RECORRIDO: recorrido });

    it("una comprobación que falla no tumba el job: lo decide el diagnóstico; y repite con el primer resultado", () => {
      mkdirSync(join(dir, "trabajo", "anterior"), { recursive: true });
      writeFileSync(join(dir, "trabajo", "anterior", "resultado.json"), "{}");
      const r = lanzar("recorrer", entorno(recorrerFalso(1, true)));
      expect(r.codigo, r.salida).toBe(0);
      const args = JSON.parse(readFileSync(join(datos, "recorrer.jsonl"), "utf8").trim()) as string[];
      expect(args).toContain("--anterior");
      expect(args.slice(args.indexOf("--commit"), args.indexOf("--commit") + 2)).toEqual(["--commit", "b".repeat(40)]);
    });

    it("sin resultado, el job falla con el código de recorrer.mjs", () => {
      const r = lanzar("recorrer", entorno(recorrerFalso(2, false)));
      expect(r.codigo).toBe(2);
    });
  });

  describe("decidir", () => {
    let nucleo = "";
    let trabajo = "";
    let bucle = "";
    let aplicacion = "";

    // Un correcciones.py de mentira: apunta sus argumentos, cambia el run.json y deja la decisión que se le da.
    function correcciones(siguiente: string): void {
      const servidor = join(nucleo, "plugins", "diverger", "server");
      mkdirSync(servidor, { recursive: true });
      writeFileSync(join(servidor, "correcciones.py"), `
import json, os, sys


def informe(run):
    return "### Validación de las pantallas\\n\\n" + "".join(f"- {l}\\n" for l in run["validacion"]["informe"])


if __name__ == "__main__":
    args = sys.argv[1:]
    with open(os.path.join(os.environ["DATOS"], "args.json"), "w") as f:
        f.write(json.dumps(args))
    ruta = os.path.join(args[args.index("--project") + 1], ".diverger", "demo", "run.json")
    with open(ruta) as f:
        run = json.load(f)
    run["validacion"] = {"ronda": 1, "informe": ["P-10: falta la pantalla o la acción."]}
    with open(ruta, "w") as f:
        json.dump(run, f)
    with open(args[args.index("--salida") + 1], "w") as f:
        json.dump({"siguiente": "${siguiente}", "ronda": 1, "tareas": [], "reescribir": [], "lineas": []}, f)
`);
    }

    beforeEach(() => {
      nucleo = join(dir, "nucleo");
      trabajo = join(dir, "trabajo");
      bucle = join(dir, "bucle");
      aplicacion = join(dir, "aplicacion");
      mkdirSync(join(trabajo, "suite"), { recursive: true });
      mkdirSync(bucle);
      mkdirSync(aplicacion);
      writeFileSync(join(bucle, "run.json"), JSON.stringify({ budget: { usedUsd: 3 } }));
    });
    const entorno = (intento: string) => ({ APLICACION: aplicacion, NUCLEO: nucleo, TRABAJO: trabajo, INTENTO: intento,
      INICIATIVA: "demo", BUCLE: bucle });

    const HAY_PYTHON = spawnSync("bash", ["-c", "command -v python3 && python3 -c 'print(1)'"]).status === 0;

    it.skipIf(!HAY_PYTHON)("pasa el diagnóstico, el plan y el coste a correcciones.py y devuelve el run.json al artefacto del bucle", () => {
      correcciones("corregir");
      writeFileSync(join(trabajo, "suite", "plan-pruebas.json"), "{}");
      writeFileSync(join(trabajo, "suite", "coste-escritura.txt"), "0.75\n");
      const r = lanzar("decidir", entorno("1"));
      expect(r.codigo, r.salida).toBe(0);
      expect(r.salidas).toBe("siguiente=corregir\n");
      const args = JSON.parse(readFileSync(join(datos, "args.json"), "utf8")) as string[];
      expect(args).toContain("--plan");
      expect(args.slice(args.indexOf("--coste-usd"), args.indexOf("--coste-usd") + 2)).toEqual(["--coste-usd", "0.75"]);
      expect(args).not.toContain("--no-reescribible");
      // Sin diagnóstico, uno «no disponible»: la decisión termina sin abrir ninguna ronda.
      expect(JSON.parse(readFileSync(join(trabajo, "diagnostico", "diagnostico.json"), "utf8"))).toMatchObject({ disponible: false });
      expect(JSON.parse(readFileSync(join(bucle, "run.json"), "utf8"))).toMatchObject({ validacion: { ronda: 1 } });
    });

    it.skipIf(!HAY_PYTHON)("al terminar, el informe va al resumen; «recorrer otra vez» ya no existe (harness#1342)", () => {
      correcciones("terminar");
      const r = lanzar("decidir", entorno("1"));
      expect(r.codigo, r.salida).toBe(0);
      // Al terminar, el informe de la validación de toda la ejecución va al resumen del job.
      expect(r.resumen.replace(/\r\n/g, "\n")).toContain("### Validación de las pantallas\n\n- P-10: falta la pantalla o la acción.\n");
      correcciones("recorrer-otra-vez");
      const otra = lanzar("decidir", entorno("1"));
      expect(otra.codigo).toBe(1);
      expect(otra.salida).toContain("La decisión «recorrer-otra-vez» no existe");
    });

    it.skipIf(!HAY_PYTHON)("con el CI fallido, pasa fallo-ci.json a correcciones.py sin diagnóstico (harness#1359)", () => {
      correcciones("corregir");
      mkdirSync(join(trabajo, "ci"));
      writeFileSync(join(trabajo, "ci", "fallo-ci.json"), "{}");
      const r = lanzar("decidir", { ...entorno("1"), CI_FALLIDO: "fallido" });
      expect(r.codigo, r.salida).toBe(0);
      const args = JSON.parse(readFileSync(join(datos, "args.json"), "utf8")) as string[];
      expect(args.slice(args.indexOf("--ci"), args.indexOf("--ci") + 2)).toEqual(["--ci", join(trabajo, "ci", "fallo-ci.json")]);
      expect(args).not.toContain("--diagnostico");
      rmSync(join(trabajo, "ci", "fallo-ci.json"));
      const sin = lanzar("decidir", { ...entorno("1"), CI_FALLIDO: "fallido" });
      expect(sin.codigo).toBe(1);
      expect(sin.salida).toContain("No ha llegado el fallo del CI");
    });

    it("sin el run.json del bucle no decide nada", () => {
      rmSync(join(bucle, "run.json"));
      const r = lanzar("decidir", entorno("1"));
      expect(r.codigo).toBe(1);
      expect(r.salida).toContain("No ha llegado el run.json del bucle");
    });
  });

  describe("corregir", () => {
    const HAY_GIT = spawnSync("git", ["--version"]).status === 0;
    let aplicacion = "";
    let trabajo = "";

    beforeEach(() => {
      aplicacion = join(dir, "aplicacion");
      trabajo = join(dir, "trabajo");
      mkdirSync(join(aplicacion, ".diverger", "demo", "tasks"), { recursive: true });
      mkdirSync(trabajo);
      const git = (...args: string[]) => spawnSync("git", args, { cwd: aplicacion, encoding: "utf8" });
      git("init", "-q", "-b", "main");
      git("-c", "user.name=x", "-c", "user.email=x@x", "commit", "-q", "--allow-empty", "-m", "inicio");
      writeFileSync(join(aplicacion, ".diverger", "demo", "tasks", "COR-R1-P-10.json"), "{}\n");
      writeFileSync(join(aplicacion, ".diverger", "demo", "run.json"), JSON.stringify({ build: { runId: "c7fbf6d2" } }));
      // git de mentira para el push, que va a GitHub; lo demás, el git de verdad.
      const real = spawnSync("bash", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
      ejecutable(join(bin, "git"), `#!/usr/bin/env bash
for a in "$@"; do [ "$a" = push ] && { echo "$*" > "$DATOS/push"; exit 0; }; done
exec "${real}" "$@"
`);
      ejecutable(join(bin, "gh"), `#!/usr/bin/env bash
case "$1 $2" in
  "api users/"*) echo 350234409 ;;
  "pr create") while [ $# -gt 0 ]; do [ "$1" = --body-file ] && cp "$2" "$DATOS/pr.md"; [ "$1" = --title ] && echo "$2" > "$DATOS/titulo"; shift; done; echo "https://github.com/DivergerThinking/app/pull/77" ;;
  "pr merge") echo "$*" > "$DATOS/merge" ;;
  *) echo "gh $* inesperado" >&2; exit 1 ;;
esac
`);
    });
    const entorno = () => ({ APLICACION: aplicacion, TRABAJO: trabajo, INICIATIVA: "demo", APP: "diverger-harness",
      GITHUB_RUN_ID: "555", LANZADO_POR: "joselcs", LANZADO_POR_ID: "1234567", LANZADO_POR_NOMBRE: "José Luis Calvo", BASE: "main" });
    const decision = (ficheros: string[]) => {
      writeFileSync(join(trabajo, "decision.json"), JSON.stringify({ siguiente: "corregir", ronda: 1, tareas: ["COR-R1-P-10"],
        ficheros, lineas: ["P-10: falta la pantalla o la acción. Aviso a @alguien ```x```"] }));
    };

    it.skipIf(!HAY_GIT)("abre la PR desde plan/<iniciativa>-<id del bucle> con los trailers que comprueba el CI y relanzan el bucle", async () => {
      decision([".diverger/demo/tasks/COR-R1-P-10.json"]);
      const r = lanzar("corregir", entorno());
      expect(r.codigo, r.salida).toBe(0);
      const git = (...args: string[]) => spawnSync("git", args, { cwd: aplicacion, encoding: "utf8" }).stdout;
      expect(git("rev-parse", "--abbrev-ref", "HEAD").trim()).toBe("plan/demo-555");
      expect(git("show", "--name-only", "--format=", "HEAD").trim()).toBe(".diverger/demo/tasks/COR-R1-P-10.json");
      const mensaje = git("log", "-1", "--format=%B");
      for (const trailer of ["Diverger-Rol: Validación", "Diverger-Modelo: ninguno", "Diverger-Tarea: COR-R1-P-10",
        "Diverger-Iniciado-por: joselcs", "Co-authored-by: José Luis Calvo <1234567+joselcs@users.noreply.github.com>",
        "Diverger-Lanzar: demo", "Diverger-Ejecucion: c7fbf6d2"]) {
        expect(mensaje).toContain(trailer);
      }
      expect(git("log", "-1", "--format=%an").trim()).toBe("diverger-harness[bot]");
      expect(readFileSync(join(datos, "push"), "utf8")).toContain("HEAD:refs/heads/plan/demo-555");
      const cuerpo = readFileSync(join(datos, "pr.md"), "utf8");
      expect(cuerpo).toContain("Lanzado por @joselcs. Bucle: https://github.com/DivergerThinking/app/actions/runs/555");
      // El CI de los trailers encuentra en ella la ejecución del bucle.
      const { bucleDelCuerpo } = (await import(pathToFileURL(join(RAIZ, "scripts", "trailers.mjs")).href)) as {
        bucleDelCuerpo: (cuerpo: string) => string | undefined };
      expect(bucleDelCuerpo(cuerpo)).toBe("555");
      // Lo que escribió el modelo va en un bloque de código con una valla más larga que la suya.
      expect(cuerpo).toContain("````text\nP-10: falta la pantalla o la acción. Aviso a @alguien ```x```\n````");
      expect(readFileSync(join(datos, "merge"), "utf8")).toContain("--auto --merge --delete-branch");
      // run.json no se versiona: no va en el commit.
      expect(existsSync(join(aplicacion, ".diverger", "demo", "run.json"))).toBe(true);
    });

    it.skipIf(!HAY_GIT)("la reparación del CI abre su PR con su propio título y el log en un bloque (harness#1359)", () => {
      writeFileSync(join(aplicacion, ".diverger", "demo", "tasks", "COR-R1-CI.json"), "{}\n");
      writeFileSync(join(trabajo, "decision.json"), JSON.stringify({ siguiente: "corregir", origen: "ci", ronda: 1,
        tareas: ["COR-R1-CI"], ficheros: [".diverger/demo/tasks/COR-R1-CI.json"],
        lineas: ["El CI de la rama base falla en 96bc4ec: tests. Tests: web/x/Lista.test.tsx > @alguien"] }));
      const r = lanzar("corregir", entorno());
      expect(r.codigo, r.salida).toBe(0);
      expect(readFileSync(join(datos, "titulo"), "utf8").trim()).toBe("chore: reparación del CI de «demo» (ronda 1)");
      const cuerpo = readFileSync(join(datos, "pr.md"), "utf8");
      expect(cuerpo).toContain("Tarea de reparación del CI de la rama base");
      expect(cuerpo).toContain("```text\nEl CI de la rama base falla en 96bc4ec");
      expect(cuerpo).not.toContain("recorrido de navegador entró");
      const mensaje = spawnSync("git", ["log", "-1", "--format=%B"], { cwd: aplicacion, encoding: "utf8" }).stdout;
      expect(mensaje).toContain("chore: tarea de reparación del CI de demo (ronda 1)");
      expect(mensaje).toContain("Diverger-Lanzar: demo");
    });

    it("no sube nada que no sea una tarea de corrección de la iniciativa", () => {
      for (const fichero of [".diverger/demo/tasks/TA-001.json", ".diverger/otra/tasks/COR-R1-P-10.json",
        ".github/workflows/ci.yml", ".diverger/demo/tasks/COR-R1-P-10.json/../../run.json"]) {
        decision([fichero]);
        const r = lanzar("corregir", entorno());
        expect(r.codigo, fichero).toBe(1);
        expect(r.salida).toContain("no es una tarea de corrección de demo");
        expect(existsSync(join(datos, "push"))).toBe(false);
      }
    });
  });
});
