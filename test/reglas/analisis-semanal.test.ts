// La revisión de seguridad de cada semana (harness#1331, ADR 0100 del harness): los análisis de cada PR se repiten sobre
// la rama por defecto aunque nadie cambie el código, y lo que encuentran va a una sola issue.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { clavesDe, principal, TITULO } from "../../scripts/analisis-semanal.mjs";

const RAIZ = join(import.meta.dirname, "..", "..");
const leer = (ruta: string): string => readFileSync(join(RAIZ, ruta), "utf8");

const NPM_LIMPIO = { vulnerabilities: {} };
const NPM_GRAVE = { vulnerabilities: { tar: { name: "tar", severity: "high", fixAvailable: { name: "tar", version: "7.5.1" },
  via: [{ name: "tar", title: "Fallo de tar", url: "https://github.com/advisories/GHSA-aaaa-bbbb-cccc", severity: "high", range: "<7.5.1" }] } } };
const TRIVY_LIMPIO = { SchemaVersion: 2, Results: [{ Target: "debian" }] };
const TRIVY_GRAVE = { SchemaVersion: 2, Results: [{ Vulnerabilities: [
  { VulnerabilityID: "CVE-2026-1", PkgName: "openssl", InstalledVersion: "3.0.1", FixedVersion: "3.0.2", Severity: "CRITICAL", Title: "Fallo de @openssl" },
  { VulnerabilityID: "CVE-2026-2", PkgName: "zlib", InstalledVersion: "1.0", FixedVersion: "", Severity: "HIGH", Title: "Sin corrección" },
  { VulnerabilityID: "CVE-2026-3", PkgName: "curl", InstalledVersion: "1.0", FixedVersion: "1.1", Severity: "LOW", Title: "Leve" }] }] };
const alerta = (nivel: string, number = 5) => ({ number, html_url: "https://github.com/acme/app/security/code-scanning/5",
  rule: { description: "Inyección", security_severity_level: nivel }, most_recent_instance: { location: { path: "src/a.ts", start_line: 9 } } });

interface Datos { npm?: unknown; trivy?: unknown; alertas?: unknown[]; abiertas?: { number: number; title: string; body: string; pull_request?: object }[];
  entorno?: Record<string, string>; excepciones?: unknown[] }

/** Ejecuta la revisión con un gh de mentira y devuelve el resultado, las órdenes sobre issues y el cuerpo escrito. */
function revisar({ npm = NPM_LIMPIO, trivy = TRIVY_LIMPIO, alertas = [], abiertas = [], entorno = {}, excepciones = [] }: Datos = {}) {
  const llamadas: string[][] = [];
  const resultado = principal({
    entorno: { AUDITORIA_HOY: "2027-01-05", RAMA: "main", RAMA_BASE: "main", REPOSITORIO: "acme/app", CODEQL: "success",
      EJECUCION: "https://github.com/acme/app/actions/runs/9", TRIVY_JSON: "trivy.json", ...entorno },
    auditar: () => JSON.stringify(npm),
    leer: (ruta) => {
      if (ruta !== "trivy.json") return JSON.stringify({ excepciones });
      if (trivy === undefined || trivy === null) throw new Error("no existe trivy.json");
      return JSON.stringify(trivy);
    },
    gh: (argumentos) => {
      llamadas.push(argumentos);
      // Como GitHub: la lista de issues solo filtra por la cuenta de Actions con este nombre. Con otro, sale vacía.
      if (argumentos[0] === "api" && argumentos.at(-1)?.startsWith("repos/acme/app/issues?")) {
        return JSON.stringify([argumentos.at(-1)?.includes("creator=github-actions%5Bbot%5D") ? abiertas : []]);
      }
      if (argumentos[0] === "api") return JSON.stringify([alertas]);
      // «gh issue list --app github-actions» no encuentra ninguna, aunque las haya (27/12/2026, diverger-nivel-0#237).
      if (argumentos[1] === "list") return "[]";
      return argumentos[1] === "create" ? "https://github.com/acme/app/issues/42\n" : "";
    },
  });
  const escrita = llamadas.find((l) => l[1] === "create" || l[1] === "edit");
  return { resultado, llamadas, ordenes: llamadas.filter((l) => l[0] === "issue" && l[1] !== "list").map((l) => l[1]),
    cuerpo: escrita ? escrita[escrita.indexOf("--body") + 1] ?? "" : "" };
}

describe("la revisión de seguridad semanal", () => {
  it("sin nada que avisar, no abre ninguna issue", () => {
    const r = revisar();
    expect(r.resultado).toEqual({ issue: null, accion: "ninguna" });
    expect(r.ordenes).toEqual([]);
  });

  it("abre una sola issue con el aviso, el paquete y la versión que lo corrige de cada análisis", () => {
    const r = revisar({ npm: NPM_GRAVE, trivy: TRIVY_GRAVE, alertas: [alerta("high"), alerta("medium", 6)] });
    expect(r.ordenes).toEqual(["create"]);
    expect(r.cuerpo).toContain("tar (GHSA-aaaa-bbbb-cccc)");
    expect(r.cuerpo).toContain("tar 7.5.1");
    expect(r.cuerpo).toContain("`openssl` 3.0.1 (CVE-2026-1)");
    expect(r.cuerpo).toContain("La corrige la 3.0.2");
    expect(r.cuerpo).toContain("`src/a.ts:9`");
    // Como el CI: sin lo que no tiene corrección, lo leve ni lo de gravedad media. Y sin mencionar a nadie.
    for (const no of ["CVE-2026-2", "CVE-2026-3", "CodeQL #6", "@openssl"]) expect(r.cuerpo).not.toContain(no);
  });

  it("la semana siguiente reescribe la misma issue y solo comenta lo nuevo", () => {
    const antes = revisar({ npm: NPM_GRAVE }).cuerpo;
    const abiertas = [{ number: 12, title: TITULO, body: antes }];
    expect(revisar({ npm: NPM_GRAVE, abiertas }).ordenes).toEqual(["edit"]);
    const r = revisar({ npm: NPM_GRAVE, trivy: TRIVY_GRAVE, abiertas });
    expect(r.ordenes).toEqual(["edit", "comment"]);
    expect(r.llamadas.at(-1)?.at(-1)).toContain("CVE-2026-1 openssl");
    expect(r.llamadas.at(-1)?.at(-1)).not.toContain("GHSA");
  });

  it("cuando ya no queda nada, la cierra", () => {
    const r = revisar({ abiertas: [{ number: 12, title: TITULO, body: "" }] });
    expect(r.ordenes).toEqual(["edit", "close"]);
    expect(r.resultado).toEqual({ issue: 12, accion: "cerrada" });
  });

  it("una excepción caducada, o que caduca pronto, la detecta esta revisión y no la siguiente PR", () => {
    const excepcion = (caduca: string) => [{ aviso: "GHSA-aaaa-bbbb-cccc", paquete: "tar", motivo: "No hay versión corregida todavía.", caduca }];
    expect(revisar({ npm: NPM_GRAVE, excepciones: excepcion("2027-01-04") }).cuerpo).toContain("caducó el 2027-01-04");
    expect(revisar({ npm: NPM_GRAVE, excepciones: excepcion("2027-01-10") }).cuerpo).toContain("caduca el 2027-01-10");
    expect(revisar({ npm: NPM_GRAVE, excepciones: excepcion("2027-03-01") }).ordenes).toEqual([]);
  });

  it("un análisis que no termina se avisa y no cierra la issue, aunque los otros estén limpios", () => {
    const abiertas = [{ number: 12, title: TITULO, body: "" }];
    expect(revisar({ entorno: { CODEQL: "failure" }, abiertas }).ordenes).toEqual(["edit", "comment"]);
    expect(revisar({ npm: { error: { summary: "sin red" } } }).cuerpo).toContain("No se ha podido hacer: sin red");
    expect(revisar({ trivy: null }).cuerpo).toContain("No se ha podido hacer: no existe trivy.json");
  });

  it("en una rama de prueba, la issue es otra y no toca la de la rama por defecto", () => {
    const r = revisar({ npm: NPM_GRAVE, entorno: { RAMA: "prueba" }, abiertas: [{ number: 12, title: TITULO, body: "" }] });
    expect(r.ordenes).toEqual(["create"]);
    expect(r.llamadas.at(-1)).toContain(`${TITULO} (rama prueba)`);
    expect(r.llamadas[0]?.at(-1)).toContain("ref=refs%2Fheads%2Fprueba");
  });

  it("solo mira las issues que abrió GitHub Actions, y un cuerpo cambiado a mano no la rompe", () => {
    const consulta = revisar({ npm: NPM_GRAVE }).llamadas.find((l) => l.at(-1)?.startsWith("repos/acme/app/issues?"));
    expect(consulta?.at(-1)).toContain("state=open&creator=github-actions%5Bbot%5D");
    expect(consulta).toContain("--paginate");
    // La API también da las PR como issues: una con el mismo título no es la issue.
    expect(revisar({ npm: NPM_GRAVE, abiertas: [{ number: 12, title: TITULO, body: "", pull_request: {} }] }).ordenes).toEqual(["create"]);
    expect(clavesDe("<!-- hallazgos: [roto] -->")).toEqual([]);
  });
});

describe("codeql.yml", () => {
  const workflow = parse(leer(".github/workflows/codeql.yml")) as {
    on: Record<string, unknown>; permissions: Record<string, string>;
    jobs: Record<string, { if?: string; needs?: string; permissions: Record<string, string>;
      steps: { run?: string; env?: Record<string, string>; "continue-on-error"?: boolean }[] }>;
  };
  const revision = workflow.jobs["revision"];

  it("se repite cada semana sobre la rama por defecto y se puede lanzar a mano", () => {
    expect(workflow.on.schedule).toEqual([{ cron: expect.stringMatching(/ \* \* 1$/) as string }]);
    expect("workflow_dispatch" in workflow.on).toBe(true);
  });

  it("la revisión no corre en las PR, corre aunque CodeQL falle y solo puede escribir issues", () => {
    expect(revision?.needs).toBe("analizar");
    expect(revision?.if).toContain("always()");
    expect(revision?.if).toContain("github.event_name == 'schedule' || github.event_name == 'workflow_dispatch'");
    expect(revision?.permissions).toEqual({ contents: "read", issues: "write", "security-events": "read" });
  });

  it("si la imagen no se construye o Trivy falla, la issue se escribe igual", () => {
    const pasos = revision?.steps ?? [];
    const ultimo = pasos.at(-1);
    expect(ultimo?.run).toBe("node scripts/analisis-semanal.mjs");
    for (const paso of pasos.filter((p) => p.run && p !== ultimo)) expect(paso["continue-on-error"]).toBe(true);
    for (const paso of pasos) expect(paso.run ?? "").not.toContain("${{");
  });

  it("usa el mismo Trivy que el CI", () => {
    const de = (ruta: string) => ["TRIVY_VERSION", "TRIVY_SHA256"].map((v) => new RegExp(`${v}: (\\S+)`).exec(leer(ruta))?.[1]);
    expect(de(".github/workflows/codeql.yml")).toEqual(de(".github/workflows/ci.yml"));
    expect(de(".github/workflows/ci.yml")).not.toContain(undefined);
  });
});
