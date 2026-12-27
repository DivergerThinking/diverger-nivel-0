// La suite de aceptación generada, contra una aplicación por HTTP (scripts/suite-staging.mjs, harness#1098).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { motivoDeOmitir, pasarSuite, resumir } from "../../scripts/suite-staging.mjs";
import type { Criterio, Pasos } from "./pasos.js";

const token = (email: string) => `x.${Buffer.from(JSON.stringify({ email })).toString("base64url")}.x`;
const TOKENS = { it: token("validacion@proyecto.com"), empleado: token("empleado@proyecto.com") };
const USERS = { ines: { email: "ines@empresa.com", staging: true }, ana: { email: "ana@empresa.com" }, luis: { email: "luis@empresa.com" } };
const alta = (as: string) => ({ as, request: "POST /api/cosas", body: { para: "{{email_luis}}" }, status: 201 });
const PASOS: Pasos = {
  schemaVersion: 1, story: "HU-APP-01", env: { CORREOS: "ines@empresa.com" }, users: USERS,
  criteria: [
    { criterion: 1, steps: [{ ...alta("ines"), check: [{ field: "de", equals: "{{email_ines}}" }, { field: "para", equals: "luis@empresa.com" }] }] },
    { criterion: 2, steps: [{ ...alta("ana"), check: [{ field: "de", equals: "{{email_ana}}" }] }] },
    { criterion: 3, steps: [{ as: null, request: "POST /api/cosas", status: 201 }] },
    { criterion: 4, needs: ["HU-APP-02"], steps: [alta("ines")] },
  ],
};

let raiz: string;
let servidor: Server;
let url: string;

beforeEach(async () => {
  raiz = mkdtempSync(join(tmpdir(), "suite-staging-"));
  const escribir = (ruta: string, datos: unknown) => {
    mkdirSync(dirname(join(raiz, ruta)), { recursive: true });
    writeFileSync(join(raiz, ruta), JSON.stringify(datos));
  };
  escribir("tests/aceptacion/HU-APP-01.pasos.json", PASOS);
  escribir(".diverger/app/tasks/HU-APP-01-app.json", { id: "HU-APP-01-app", story: "HU-APP-01", status: "done" });
  escribir(".diverger/app/tasks/HU-APP-02-app.json", { id: "HU-APP-02-app", story: "HU-APP-02", status: "pending" });
  // Una aplicación que dice quién hizo la petición y rechaza la que no tiene sesión.
  servidor = createServer((peticion, respuesta) => {
    const trozos: Buffer[] = [];
    peticion.on("data", (t: Buffer) => trozos.push(t)).on("end", () => {
      const parte = peticion.headers.authorization?.split(".")[1];
      const persona = parte ? (JSON.parse(Buffer.from(parte, "base64url").toString()) as { email: string }).email : undefined;
      const cuerpo = Buffer.concat(trozos).toString();
      respuesta.writeHead(persona ? 201 : 401, { "content-type": "application/json" });
      respuesta.end(JSON.stringify(persona ? { ...(JSON.parse(cuerpo) as object), de: persona } : { error: "Inicia sesión" }));
    });
  });
  await new Promise<void>((listo) => servidor.listen(0, "127.0.0.1", listo));
  url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise((listo) => servidor.close(listo));
  rmSync(raiz, { recursive: true, force: true });
});

describe("la suite de aceptación en staging", () => {
  it("entra con la cuenta de IT y la del empleado, y dice qué pasa, qué falla y qué no se ejecuta", async () => {
    const filas = await pasarSuite(raiz, url, TOKENS);
    expect(filas.map((f) => [f.criterio, f.resultado])).toEqual([[1, "pasa"], [2, "pasa"], [3, "falla"], [4, "omitido"]]);
    expect(filas[2]?.detalle).toContain("respondió 401 y se esperaba 201");
    expect(filas[3]?.detalle).toBe("espera a HU-APP-02");
    expect(resumir(filas)).toContain("Pasan 2, fallan 1 y no se ejecutan 1");
  });

  it.each<[string, Partial<Pasos>, Partial<Criterio>]>([
    ["no se comprueba con la API", {}, { notExecutable: "Se ve en la pantalla" }],
    ["fija la fecha de hoy", {}, { steps: [{ today: "2026-12-19" }, alta("ines")] }],
    ["necesita 2 personas sin permisos", {}, { steps: [{ together: [alta("ana"), alta("luis")], answers: [] }] }],
    ["necesita LIMITE con un valor", { env: { LIMITE: "3" } }, {}],
    ["necesita dos cuentas en CORREOS", { env: { CORREOS: "ines@empresa.com, ana@empresa.com" } }, { steps: [alta("ines"), alta("ana")] }],
  ])("omite el criterio que staging no puede reproducir: %s", (motivo, pasos, criterio) => {
    expect(motivoDeOmitir({ ...PASOS, ...pasos }, { criterion: 1, steps: [alta("ines")], ...criterio }, new Set(["HU-APP-01"]))).toContain(motivo);
  });

  it("una aplicación que no responde es un fallo del criterio, no del script", async () => {
    const filas = await pasarSuite(raiz, "http://127.0.0.1:1", TOKENS);
    expect(filas[0]).toMatchObject({ resultado: "falla" });
    expect(filas[0]?.detalle).toContain("No se pudo ejecutar");
  });

  it("como orden, sin las cuentas se para; el flujo la lanza en el único job que las tiene, sin cambiar su resultado", () => {
    const script = join(import.meta.dirname, "..", "..", "scripts", "suite-staging.mjs");
    const r = spawnSync(process.execPath, [script, join(raiz, "suite.json")], { encoding: "utf8", env: { PATH: process.env.PATH } });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("DIVERGER_ID_TOKEN_IT");
  });

  /** Lanza el script como en el flujo, con el estado de otra carpeta. */
  const lanzar = async (carpeta: string): Promise<{ codigo: number | null; salida: string }> => {
    const proceso = spawn(process.execPath, [join(import.meta.dirname, "..", "..", "scripts", "suite-staging.mjs"), join(raiz, "suite.json"), carpeta],
      { env: { PATH: process.env.PATH, URL: url, DIVERGER_ID_TOKEN_IT: TOKENS.it, DIVERGER_ID_TOKEN_EMPLEADO: TOKENS.empleado } });
    let salida = "";
    proceso.stdout.on("data", (t: Buffer) => { salida += t.toString(); });
    return new Promise((listo) => proceso.on("close", (codigo) => { listo({ codigo, salida }); }));
  };
  const resultado = () => (JSON.parse(readFileSync(join(raiz, "suite.json"), "utf8")) as { criterios: { resultado: string }[] }).criterios;

  it("como orden, lee la suite y las historias hechas de la carpeta que se le da", async () => {
    const { codigo, salida } = await lanzar(raiz);
    expect(codigo).toBe(0);
    expect(resultado().map((c) => c.resultado)).toEqual(["pasa", "pasa", "falla", "omitido"]);
    expect(salida).not.toContain("no ha ejecutado ningún criterio");
  });

  it("si no ejecuta ningún criterio, avisa: no es un resultado", async () => {
    writeFileSync(join(raiz, ".diverger/app/tasks/HU-APP-01-app.json"), JSON.stringify({ id: "HU-APP-01-app", story: "HU-APP-01", status: "pending" }));
    const { codigo, salida } = await lanzar(raiz);
    expect(codigo).toBe(0);
    expect(resultado().every((c) => c.resultado === "omitido")).toBe(true);
    expect(salida).toContain("::warning::La suite de aceptación no ha ejecutado ningún criterio en staging");
  });

  it("el flujo la lanza una vez, con el commit que sirve staging y no con el que arrancó el bucle", () => {
    const flujo = parse(readFileSync(join(import.meta.dirname, "..", "..", ".github", "workflows", "diverger-recorrido.yml"), "utf8")) as {
      jobs: Record<string, { steps: { name?: string; run?: string; uses?: string; with?: Record<string, string> }[] }> };
    const orden = 'node scripts/suite-staging.mjs "$TRABAJO/resultado/suite.json" aplicacion';
    const con = Object.values(flujo.jobs).filter((j) => j.steps.some((s) => s.run === orden));
    expect(con).toHaveLength(1);
    const pasos = con[0]?.steps ?? [];
    const descarga = pasos.findIndex((s) => s.with?.path === "aplicacion");
    expect(pasos[descarga]?.with?.ref).toBe("${{ inputs.sha }}");
    expect(descarga).toBeLessThan(pasos.findIndex((s) => s.run === orden));
  });
});
