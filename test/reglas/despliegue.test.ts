// Despliegue continuo en staging (EN-FM-04, ADR 0015 del harness): lo que se puede comprobar leyendo
// los workflows y infra/ sin GCP. Que de verdad despliegue, y que un worker no pueda, se prueba en el
// proyecto de pruebas (README, «Despliegue en staging»).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";

const RAIZ = join(import.meta.dirname, "..", "..");
const WORKFLOWS = join(RAIZ, ".github", "workflows");

function leer(ruta: string): string {
  return readFileSync(join(RAIZ, ruta), "utf8");
}

/** Los jobs de un workflow por su nombre, con su texto sin comentarios (dos espacios de sangría bajo «jobs:»). */
function jobs(workflow: string): Record<string, string> {
  const bloque = (workflow.split(/^jobs:\s*$/m)[1] ?? "").replace(/^\s*#.*\n/gm, "");
  const partes = bloque.split(/^ {2}([\w-]+):\s*$/m);
  const resultado: Record<string, string> = {};
  for (let i = 1; i < partes.length - 1; i += 2) resultado[partes[i] ?? ""] = partes[i + 1] ?? "";
  return resultado;
}

/** Lo que va antes de «jobs:»: el disparador y los permisos de todo el workflow. */
function cabecera(workflow: string): string {
  return workflow.split(/^jobs:\s*$/m)[0] ?? "";
}

const workflows = readdirSync(WORKFLOWS)
  .filter((nombre) => /\.ya?ml$/.test(nombre))
  .map((nombre) => ({ nombre, texto: readFileSync(join(WORKFLOWS, nombre), "utf8") }));

// El único environment que puede tener: diverger-app, el de la clave de la App (harness#660). No es el de staging, el
// único que acepta la cuenta de despliegue.
const ENTORNO_APP = "    environment:\n      name: diverger-app\n      deployment: false\n";

const ci = leer(".github/workflows/ci.yml");
const despliegue = jobs(ci).despliegue ?? "";

describe("despliegue en staging", () => {
  it("el CI tiene el job despliegue, detrás de la calidad, la imagen y la infraestructura", () => {
    expect(despliegue).not.toBe("");
    expect(despliegue).toMatch(/^ {4}needs: \[calidad, imagen, infraestructura\]$/m);
  });

  it("solo despliega al integrar en main y si el repositorio tiene el despliegue configurado", () => {
    const condicion = /^ {4}if: (.+)$/m.exec(despliegue)?.[1] ?? "";
    expect(condicion).toContain("github.ref == 'refs/heads/main'");
    expect(condicion).toContain("github.event_name != 'pull_request'");
    expect(condicion).toContain("vars.GCP_WIF_PROVIDER != ''");
    expect(cabecera(ci)).toMatch(/^ {2}push:\n {4}branches: \[main\]$/m);
  });

  it("corre en el environment staging, el único que acepta la cuenta de despliegue", () => {
    expect(despliegue).toMatch(/^ {4}environment:\n {6}name: staging$/m);
    expect(despliegue).toMatch(/^ {6}cancel-in-progress: false$/m);
  });

  it("entra en GCP con Workload Identity Federation y la cuenta de despliegue, sin claves", () => {
    expect(despliegue).toMatch(/^ {6}id-token: write$/m);
    expect(despliegue).toContain("uses: google-github-actions/auth@");
    expect(despliegue).toContain("workload_identity_provider: ${{ vars.GCP_WIF_PROVIDER }}");
    expect(despliegue).toContain("service_account: ${{ vars.GCP_DEPLOY_SA }}");
    for (const { nombre, texto } of workflows) {
      expect(texto, nombre).not.toMatch(/credentials_json|GOOGLE_CREDENTIALS|service_account_key|secrets\.GCP/);
      expect(texto, nombre).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key"/);
    }
  });

  it("despliega la imagen analizada: la sube a Artifact Registry y la despliega por su digest", () => {
    expect(jobs(ci).imagen).toContain("docker save aplicacion:ci");
    expect(despliegue).toContain("docker load");
    expect(despliegue).not.toContain("docker build");
    expect(despliegue).toContain('docker push "$IMAGEN"');
    expect(despliegue).not.toContain("RepoDigests");
    expect(despliegue).toContain("-docker.pkg.dev/$proyecto/$aplicacion/$aplicacion:$GITHUB_SHA");
  });

  it("despliega con Cloud Deploy y no directamente en Cloud Run", () => {
    expect(despliegue).toContain("gcloud deploy releases create");
    expect(despliegue).toContain('--delivery-pipeline "$APLICACION"');
    expect(despliegue).toContain("gcloud deploy rollouts list");
    for (const prohibido of [/gcloud run deploy/, /gcloud run services (update|replace)/, /gcloud run services update-traffic/, /\btofu (apply|destroy)\b/, /\bterraform (apply|destroy)\b/]) {
      expect(despliegue).not.toMatch(prohibido);
    }
  });

  // ADR 0013: la imagen y la revisión son del despliegue continuo; el resto del servicio, de infra/.
  it("solo cambia la imagen: el manifiesto es el del servicio desplegado con la imagen nueva", () => {
    expect(despliegue).toContain("gcloud run services describe \"$APLICACION\" --project \"$PROYECTO\" --region \"$REGION\" --format export");
    const yq = /yq -i '([^']+)'/.exec(despliegue)?.[1] ?? "";
    const cambios = yq.split("|").map((cambio) => cambio.trim());
    expect(cambios).toEqual([
      "del(.metadata.namespace)",
      "del(.spec.template.metadata.name)",
      // Cloud Deploy fija el tráfico en su revisión: tras un fallo quedaría en la revisión rota.
      "del(.spec.traffic)",
      ".spec.template.spec.containers[0].image = strenv(IMAGEN)",
    ]);
    expect(despliegue).toContain('--from-run-manifest "$RUNNER_TEMP/despliegue/service.yaml"');
  });

  it("comprueba que staging sirve la imagen nueva y responde", () => {
    expect(despliegue).toContain('test "$desplegada" = "$IMAGEN"');
    expect(despliegue).toContain('"$url/api/salud"');
  });

  it("lee el proyecto, la región, la aplicación y el almacén de infra/staging.tfvars", () => {
    expect(despliegue).toContain("infra/staging.tfvars");
    const staging = leer("infra/staging.tfvars");
    for (const dato of ["proyecto", "region", "aplicacion", "almacen_cloud_deploy"]) {
      expect(staging).toMatch(new RegExp(`^${dato}\\s*=\\s*"[^"]+"$`, "m"));
    }
  });

  // EN-FM-03 y ADR 0020: sin GOOGLE_CLIENT_ID la API protegida responde 503 a todos, y el
  // validador en staging pide su token de identidad con esa audiencia.
  it("staging tiene el ID del cliente OAuth de Google", () => {
    const staging = leer("infra/staging.tfvars");
    expect(staging).toMatch(/^google_client_id\s*=\s*"\d+-[a-z0-9]+\.apps\.googleusercontent\.com"$/m);
  });
});

// #76: desde el 12/11/2026, Docker apunta a la imagen cargada con «docker load» también el digest
// «aplicacion@sha256:…», y va el primero en RepoDigests. Se desplegaba ese nombre sin registro, y Cloud Run
// lo buscaba en Docker Hub. El paso se ejecuta aquí de verdad, con un docker falso que se porta así.
// Solo en Linux, donde corre el script: en Windows, el bash del PATH puede ser el de WSL (harness#1501).
const HAY_BASH = process.platform !== "win32" && spawnSync("bash", ["-c", "true"]).status === 0;
const PASOS = (parse(ci) as { jobs: { despliegue: { steps: { name?: string; run?: string }[] } } }).jobs.despliegue.steps;
const SUBIR = PASOS.find((p) => p.name === "Subir la imagen a Artifact Registry")?.run ?? "";
const REPOSITORIO = "europe-west1-docker.pkg.dev/proyecto/app/app";
const DIGEST = "sha256:764fd04494e5456d5219aae381b8e7135939b627b4ac549d42ff0087126147b7";

describe.skipIf(!HAY_BASH)("la imagen que se despliega (#76)", () => {
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "despliegue-"));
  });
  afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

  /** Ejecuta el paso con gcloud y docker falsos; push responde con «salidaPush». Devuelve el código y la imagen. */
  function subir(salidaPush: string): { codigo: number | null; imagen: string; salida: string } {
    const falso = (nombre: string, cuerpo: string) => {
      writeFileSync(join(dir, nombre), `#!/usr/bin/env bash\n${cuerpo}\n`, { mode: 0o755 });
    };
    falso("gcloud", "exit 0");
    falso(
      "docker",
      [
        'case "$1" in',
        `  push) printf '%s\\n' "The push refers to repository [${REPOSITORIO}]" "$SALIDA_PUSH" ;;`,
        `  inspect) echo "aplicacion@${DIGEST}" ;;`,
        "esac",
      ].join("\n"),
    );
    const salida = join(dir, "salida");
    writeFileSync(salida, "");
    const orden = `PATH="$(cygpath -u "$BIN" 2>/dev/null || echo "$BIN"):$PATH"\n${SUBIR}`;
    const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", orden], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, BIN: dir, RUNNER_TEMP: dir, GITHUB_OUTPUT: salida, REGION: "europe-west1", IMAGEN: `${REPOSITORIO}:abc123`, SALIDA_PUSH: salidaPush },
    });
    const imagen = /^imagen=(.*)$/m.exec(readFileSync(salida, "utf8"))?.[1] ?? "";
    return { codigo: r.status, imagen, salida: r.stdout + r.stderr };
  }

  it("despliega el repositorio de Artifact Registry con el digest que da el push, no el nombre local", () => {
    const r = subir(`abc123: digest: ${DIGEST} size: 856`);
    expect(r.codigo, r.salida).toBe(0);
    expect(r.imagen).toBe(`${REPOSITORIO}@${DIGEST}`);
  });

  it("falla si el push no da digest", () => {
    const r = subir("abc123: pushed");
    expect(r.codigo).not.toBe(0);
    expect(r.salida).toContain("::error::");
    expect(r.imagen).toBe("");
  });
});

// RQ.034: ningún agente tiene credenciales de despliegue. Un worker corre en su propio job y puede
// pedir un token de GitHub (lo necesita el Collector de la telemetría, ADR 0007), pero la cuenta de
// despliegue solo lo acepta de un job del environment staging.
describe("los workers no pueden desplegar", () => {
  const todos = workflows.flatMap(({ nombre, texto }) =>
    Object.entries(jobs(texto)).map(([job, cuerpo]) => ({ nombre, job, cuerpo })),
  );

  it("ningún workflow da id-token a todos sus jobs", () => {
    for (const { nombre, texto } of workflows) expect(cabecera(texto).replace(/^\s*#.*$/gm, ""), nombre).not.toContain("id-token");
  });

  it("solo los jobs del environment staging usan la cuenta de despliegue", () => {
    // La comprobación previa del bucle (EN-GP-04) mira que la variable no está vacía: es la única vez que la nombra, en el
    // env de ese paso, y ningún paso del bucle entra en GCP con ella.
    const LINEA_PREVIA = "          GCP_DEPLOY_SA: ${{ vars.GCP_DEPLOY_SA }}\n";
    const bucle = todos.find(({ nombre, job }) => nombre === "diverger-bucle.yml" && job === "bucle");
    expect(bucle?.cuerpo.split("GCP_DEPLOY_SA")).toHaveLength(3);
    expect(bucle?.cuerpo).toContain(LINEA_PREVIA);
    const conCuenta = todos.filter(({ cuerpo }) => cuerpo.replace(LINEA_PREVIA, "").includes("GCP_DEPLOY_SA"));
    expect(conCuenta.map(({ job }) => job)).toEqual(["despliegue"]);
    for (const { nombre, job, cuerpo } of conCuenta) {
      expect(cuerpo, `${nombre}/${job}`).toMatch(/^ {4}environment:\n {6}name: staging$/m);
    }
  });

  it("ningún job que lanza Claude Code está en otro environment que diverger-app ni usa la cuenta de despliegue", () => {
    const conAgente = todos.filter(({ cuerpo }) => /anthropics\/claude-code-action|\bclaude -p\b|@anthropic-ai\/claude-code/.test(cuerpo));
    for (const { nombre, job, cuerpo } of conAgente) {
      expect(cuerpo.replace(ENTORNO_APP, ""), `${nombre}/${job}`).not.toMatch(/environment:|GCP_DEPLOY_SA/);
    }
  });

  // Revisado el 30/10/2026 (ADR 0007): un worker puede tener id-token para la telemetría, pero en GCP
  // solo puede pedir la cuenta de telemetría, que solo escribe logs y métricas.
  it("un job que lanza Claude Code con id-token solo pide la cuenta de telemetría", () => {
    const conAgente = todos.filter(({ cuerpo }) => /anthropics\/claude-code-action|\bclaude -p\b|@anthropic-ai\/claude-code/.test(cuerpo));
    expect(conAgente.map(({ nombre, job }) => `${nombre}/${job}`)).toContain("diverger-worker.yml/worker");
    for (const { nombre, job, cuerpo } of conAgente.filter(({ cuerpo }) => /^ {6}id-token: write\b/m.test(cuerpo))) {
      const cuentas = [...cuerpo.matchAll(/service_account: (.+)$/gm)].map((m) => m[1]?.trim());
      expect(cuentas, `${nombre}/${job}`).toEqual(["${{ vars.GCP_TELEMETRY_SA }}"]);
      expect(cuerpo.replace(ENTORNO_APP, ""), `${nombre}/${job}`).not.toMatch(/^ {4}environment:/m);
    }
  });

  it("el job despliegue no lanza Claude Code", () => {
    expect(despliegue).not.toMatch(/claude/i);
  });
});

// G2 de la auditoría de seguridad del harness (harness#660, ADR 0037 del harness): la clave de la GitHub App es un
// secreto del environment diverger-app, que solo admite la rama main, y no del repositorio. Un workflow subido en otra
// rama no la lee: GitHub solo da los secretos de un environment a los jobs que lo nombran, y compara su regla de ramas
// con el GITHUB_REF de la ejecución. Con deployment: false no se crea un despliegue en cada job; que la regla de ramas
// siga valiendo así lo da a entender GitHub, y lo comprobará una prueba real, todavía pendiente (harness#660).
describe("la clave de la App solo en el environment diverger-app", () => {
  const todos = workflows.flatMap(({ nombre, texto }) =>
    Object.entries(jobs(texto)).map(([job, cuerpo]) => ({ nombre, job, cuerpo })),
  );
  const BLOQUE_APP = /^ {4}environment:\n {6}name: diverger-app\n {6}deployment: false$/m;

  // Ningún job usa la clave fuera de diverger-app: el job abrir de diverger-plan.yml corría con el push de una rama
  // plan/**, con la versión del workflow de esa rama, y ahora se lanza en la rama base (harness#1153).
  it("diverger-plan.yml no se dispara con el push de una rama, que ejecutaría el workflow de esa rama", () => {
    const texto = workflows.find(({ nombre }) => nombre === "diverger-plan.yml")?.texto ?? "";
    expect(texto, "diverger-plan.yml").not.toBe("");
    expect(texto).not.toMatch(/^ {2}push:/m);
    expect(texto).toMatch(/^ {2}workflow_dispatch:/m);
  });

  it("los jobs que piden el token de la App son los del bucle y su análisis, la validación de las pantallas, el worker, la tarjeta, el plan y la revisión de una sesión", () => {
    const conClave = todos.filter(({ cuerpo }) => cuerpo.includes("secrets.DIVERGER_HARNESS_APP_KEY"));
    expect(conClave.map(({ nombre, job }) => `${nombre}/${job}`).sort()).toEqual([
      "diverger-bucle.yml/analisis", "diverger-bucle.yml/bucle", "diverger-plan.yml/abrir", "diverger-recorrido.yml/decidir",
      "diverger-recorrido.yml/diagnosticar", "diverger-recorrido.yml/escribir", "diverger-recorrido.yml/recorrer",
      "diverger-revision.yml/revisar", "diverger-tarjeta.yml/hecho", "diverger-worker.yml/worker"]);
  });

  it("cada token de la App se pide con client-id, no con app-id, que está obsoleta (harness#1142)", () => {
    for (const { nombre, texto } of workflows) {
      const pasos = texto.split(/\n {6}- /).filter((paso) => paso.includes("actions/create-github-app-token@"));
      for (const paso of pasos) {
        expect(paso, nombre).toContain("client-id: ${{ vars.DIVERGER_HARNESS_APP_CLIENT_ID }}");
        expect(paso, nombre).not.toMatch(/^\s*app-id:/m);
      }
    }
    expect(workflows.map(({ texto }) => texto).join("\n")).not.toContain("vars.DIVERGER_HARNESS_APP_ID");
  });

  it("cada job que usa la clave de la App declara el environment diverger-app sin crear un despliegue", () => {
    for (const { nombre, job, cuerpo } of todos.filter(({ cuerpo }) => cuerpo.includes("secrets.DIVERGER_HARNESS_APP_KEY"))) {
      expect(cuerpo, `${nombre}/${job}`).toMatch(BLOQUE_APP);
    }
  });

  it("ningún otro job entra en el environment diverger-app", () => {
    const conEntorno = todos.filter(({ cuerpo }) => cuerpo.includes("diverger-app"));
    for (const { nombre, job, cuerpo } of conEntorno) {
      expect(cuerpo, `${nombre}/${job}`).toContain("secrets.DIVERGER_HARNESS_APP_KEY");
    }
  });

  // Se tolera la línea del paso previo del bucle (EN-GP-04), que solo mira que la variable con el nombre de la cuenta no
  // está vacía: es un nombre, no una credencial, y la cuenta de despliegue solo acepta el environment staging.
  it("un job del environment diverger-app no usa la cuenta de despliegue", () => {
    for (const { nombre, job, cuerpo } of todos.filter(({ cuerpo }) => BLOQUE_APP.test(cuerpo))) {
      expect(cuerpo.replace("          GCP_DEPLOY_SA: ${{ vars.GCP_DEPLOY_SA }}\n", ""), `${nombre}/${job}`)
        .not.toContain("GCP_DEPLOY_SA");
    }
  });
});

// Las acciones de artefactos en Node.js 24 (harness#1339): la v4 de upload-artifact corre en Node.js 20, que GitHub ha
// dejado obsoleto, y deja de funcionar cuando lo retire, con el run.json del bucle, el recorrido y el diagnóstico.
// Todas en la misma versión, por sha, para que no vuelvan a mezclarse.
describe("acciones de artefactos", () => {
  const VERSIONES: Record<string, string> = {
    "actions/upload-artifact": "cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2",
    "actions/download-artifact": "9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2",
  };

  it("upload-artifact y download-artifact van en la misma versión con Node.js 24 en todos los workflows", () => {
    let usos = 0;
    for (const { nombre, texto } of workflows) {
      for (const [, accion, version] of texto.matchAll(/uses: (actions\/(?:upload|download)-artifact)@(.+)$/gm)) {
        expect(version, `${nombre}: ${accion}`).toBe(VERSIONES[accion ?? ""]);
        usos++;
      }
    }
    expect(usos).toBeGreaterThan(0);
  });
});
