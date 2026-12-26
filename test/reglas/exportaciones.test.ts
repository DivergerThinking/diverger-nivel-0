// El proveedor exporta lo que sus consumidores dicen que importan de su index.ts (ADR 0044 y harness#1225). Se prueba
// con el caso del nivel 1: prestamos importa listarEquipos y obtenerEquipo de equipos, y con workers sonnet y haiku
// equipos no los exportó. El script se ejecuta como en npm run check, en un repositorio de prueba.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const RAIZ = join(import.meta.dirname, "..", "..");
const SCRIPT = join(RAIZ, "scripts", "exportaciones.mjs");
let repo = "";

function escribir(ruta: string, texto: string): void {
  mkdirSync(join(repo, dirname(ruta)), { recursive: true });
  writeFileSync(join(repo, ruta), texto);
}

function tarea(id: string, context: string, status = "pending"): void {
  escribir(`.diverger/prestamo/tasks/${id}.json`, JSON.stringify({ id, context, status }));
}

/** Ejecuta el script en el repositorio de prueba, con la tarea en curso que se le pase en el entorno. */
function comprobar(env: Record<string, string> = {}): { codigo: number | null; errores: string } {
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DIVERGER_TAREA" && k !== "GITHUB_HEAD_REF"));
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: repo, encoding: "utf8", env: { ...limpio, ...env } });
  return { codigo: r.status, errores: r.stderr };
}

const PRESTAMOS = "# Préstamos\n\n## Dependencias\n\n- `equipos`: `listarEquipos`, `obtenerEquipo`. Para saber si un equipo " +
  "existe y leer su nombre.\n\n## Decisiones\n";

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "exportaciones-"));
  escribir("spec/manifiesto.json", JSON.stringify({ contexts: [
    { id: "equipos", module: "src/equipos", dependsOn: [] },
    { id: "prestamos", module: "src/prestamos", dependsOn: ["equipos"] },
  ] }));
  escribir("spec/contextos/prestamos/contexto.md", PRESTAMOS);
  // Lo que exportó equipos con sonnet en un nivel (diverger-nivel-1#633): ni listarEquipos ni obtenerEquipo.
  escribir("src/equipos/index.ts", 'export { esCuentaDeIT } from "./cuentas.js";\nexport type { EquipoCreado } from "./equipos.js";\n');
  escribir("src/equipos/cuentas.ts", "export const esCuentaDeIT = (c: string) => c.endsWith('@it');\n");
  escribir("src/equipos/equipos.ts", "export interface EquipoCreado { id: string }\n");
  tarea("HU-ACC-02-equipos", "equipos", "done");
  tarea("HU-INV-01-equipos", "equipos");
  tarea("HU-ACC-01-prestamos", "prestamos");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("exportaciones.mjs", () => {
  it("la última tarea del proveedor falla si no exporta lo que pide el consumidor", () => {
    const r = comprobar({ DIVERGER_TAREA: "HU-INV-01-equipos" });
    expect(r.codigo).toBe(1);
    expect(r.errores).toContain("no exporta «listarEquipos», «obtenerEquipo», que prestamos importa de equipos");
  });

  it("pasa cuando lo exporta, también reexportado de otro fichero", () => {
    escribir("src/equipos/lista.ts", "export function listarEquipos() { return []; }\nexport const obtenerEquipo = () => undefined;\n");
    escribir("src/equipos/index.ts", 'export * from "./lista.js";\nexport { esCuentaDeIT } from "./cuentas.js";\n');
    expect(comprobar({ DIVERGER_TAREA: "HU-INV-01-equipos" })).toEqual({ codigo: 0, errores: "" });
  });

  it("no exige nada mientras al proveedor le quedan otras tareas pendientes", () => {
    expect(comprobar({ DIVERGER_TAREA: "HU-ACC-02-equipos" }).codigo).toBe(0);
  });

  it("la tarea en curso sale también de la rama de la PR", () => {
    expect(comprobar({ GITHUB_HEAD_REF: "diverger/prestamo/HU-INV-01-equipos" }).codigo).toBe(1);
    expect(comprobar({ GITHUB_HEAD_REF: "main" }).codigo).toBe(0);
  });

  it("con todas las tareas del proveedor hechas, lo exige en cualquier PR, como la del consumidor", () => {
    tarea("HU-INV-01-equipos", "equipos", "done");
    expect(comprobar({ GITHUB_HEAD_REF: "diverger/prestamo/HU-ACC-01-prestamos" }).codigo).toBe(1);
  });

  it("lee solo los nombres que siguen a los dos puntos, también en inglés", () => {
    escribir("spec/contextos/prestamos/contexto.md",
      "# Loans\n\n## Dependencies\n\n- `equipos`: `listarEquipos` and `obtenerEquipo`. Uses `otraCosa` too.\n");
    escribir("src/equipos/index.ts", "export const listarEquipos = 1;\nexport const obtenerEquipo = 2;\n");
    expect(comprobar({ DIVERGER_TAREA: "HU-INV-01-equipos" }).codigo).toBe(0);
  });

  it("sin nombres declarados ni spec/ no comprueba nada", () => {
    escribir("spec/contextos/prestamos/contexto.md", "# Préstamos\n\n## Dependencias\n\n- `equipos`: para leer los equipos.\n");
    expect(comprobar({ DIVERGER_TAREA: "HU-INV-01-equipos" }).codigo).toBe(0);
    rmSync(join(repo, "spec"), { recursive: true });
    expect(comprobar().codigo).toBe(0);
  });

  it("forma parte de npm run check y el worker le pasa su tarea al contenedor", () => {
    const paquete = JSON.parse(readFileSync(join(RAIZ, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(paquete.scripts["lint:exports"]).toBe("node scripts/exportaciones.mjs");
    expect(paquete.scripts.check).toContain("npm run lint:exports");
    const comprobacion = readFileSync(join(RAIZ, ".github", "diverger", "worker-comprobar.sh"), "utf8");
    expect(comprobacion).toContain('-e DIVERGER_TAREA="${TAREA:-}"');
  });
});
