// El contexto proveedor exporta lo que sus consumidores dicen que importan de su index.ts (ADR 0044 y harness#1225).
// Uso: node scripts/exportaciones.mjs (lo ejecuta npm run check).
//
// Cada contexto que consume otro nombra en el «## Dependencias» de su contexto.md lo que importa de él, entre comillas
// invertidas justo después de los dos puntos: «- `equipos`: `listarEquipos`, `obtenerEquipo`. Para qué». validate_spec
// del harness exige esa forma. Aquí se exige al proveedor: cuando su contexto ya no tiene más tareas pendientes que la
// que se está construyendo, su index.ts exporta cada nombre. Antes no, porque el código que lo responde puede no
// existir aún, y el plan pone al consumidor detrás de todas las tareas del proveedor (regla 3 del ADR 0012).
//
// No depende del modelo del worker: en el nivel 1, con workers sonnet y haiku, equipos no exportó listarEquipos aunque
// prestamos lo pedía, y la tarea de prestamos se paró (harness#1225). Con esto, falla la del proveedor, que lo arregla.
//
// La tarea en curso sale de DIVERGER_TAREA (el job del worker), de la rama de la PR (GITHUB_HEAD_REF, en el CI) o de la
// rama de git (en la máquina de una persona).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const LINEA = /^\s*[-*]\s+`([a-z0-9][a-z0-9-]*)`\s*:\s*(.*)$/;
const NOMBRE = /^\s*`([^`]+)`\s*(,|\by\b|\band\b)?/;
const IDENTIFICADOR = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const SECCIONES = ["## dependencias", "## dependencies"];

/** Lo que el contexto.md de un consumidor importa de cada contexto: { equipos: ["listarEquipos", …] }. */
export function dependencias(texto) {
  const nombres = {};
  let dentro = false;
  for (const linea of texto.split(/\r?\n/)) {
    if (linea.startsWith("## ")) {
      dentro = SECCIONES.includes(linea.trim().toLowerCase());
      continue;
    }
    const encontrada = dentro ? LINEA.exec(linea) : null;
    if (!encontrada) continue;
    const lista = (nombres[encontrada[1]] ??= []);
    let resto = encontrada[2];
    for (;;) {
      const nombre = NOMBRE.exec(resto);
      if (!nombre || !IDENTIFICADOR.test(nombre[1])) break;
      lista.push(nombre[1]);
      resto = resto.slice(nombre[0].length);
      if (!nombre[2]) break;
    }
  }
  return nombres;
}

/** Los nombres que exporta un index.ts, también los que reexporta de otros ficheros, según el compilador. */
export function exportados(fichero) {
  const programa = ts.createProgram([fichero], { allowJs: false, noEmit: true, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022, skipLibCheck: true });
  const fuente = programa.getSourceFile(fichero);
  const comprobador = programa.getTypeChecker();
  const modulo = fuente && comprobador.getSymbolAtLocation(fuente);
  return new Set(modulo ? comprobador.getExportsOfModule(modulo).map((s) => s.getName()) : []);
}

function json(ruta) {
  try {
    return JSON.parse(readFileSync(ruta, "utf8"));
  } catch {
    return undefined;
  }
}

/** Las tareas del plan de todas las iniciativas: [{ id, context, status }]. */
function tareas(raiz) {
  const carpeta = join(raiz, ".diverger");
  if (!existsSync(carpeta)) return [];
  const todas = [];
  for (const iniciativa of readdirSync(carpeta, { withFileTypes: true })) {
    const dir = join(carpeta, iniciativa.name, "tasks");
    if (!iniciativa.isDirectory() || !existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".json"))) {
      const tarea = json(join(dir, f));
      if (tarea && typeof tarea === "object") todas.push(tarea);
    }
  }
  return todas;
}

/** La tarea que se está construyendo, o undefined. */
export function tareaEnCurso(env = process.env, raiz = ".") {
  if (env.DIVERGER_TAREA) return env.DIVERGER_TAREA;
  const deRama = (rama) => /^diverger\/[a-z0-9][a-z0-9-]{0,63}\/([^/]+)$/.exec(rama ?? "")?.[1];
  if (deRama(env.GITHUB_HEAD_REF)) return deRama(env.GITHUB_HEAD_REF);
  const git = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: raiz, encoding: "utf8" });
  return git.status === 0 ? deRama(git.stdout.trim()) : undefined;
}

/** Los fallos: [{ proveedor, consumidor, faltan: [...] }]. Sin spec/ no hay nada que comprobar. */
export function comprobar(raiz = ".", env = process.env) {
  const manifiesto = json(join(raiz, "spec", "manifiesto.json"));
  if (!manifiesto || !Array.isArray(manifiesto.contexts)) return [];
  const modulos = Object.fromEntries(manifiesto.contexts.map((c) => [c.id, c.module]));
  const enCurso = tareaEnCurso(env, raiz);
  const plan = tareas(raiz);
  const pendiente = (ctx) => plan.some((t) => t.context === ctx && t.status !== "done" && t.id !== enCurso);
  const fallos = [];
  for (const consumidor of manifiesto.contexts) {
    const ruta = join(raiz, "spec", "contextos", consumidor.id, "contexto.md");
    if (!existsSync(ruta)) continue;
    const pide = dependencias(readFileSync(ruta, "utf8"));
    for (const proveedor of consumidor.dependsOn ?? []) {
      const nombres = pide[proveedor] ?? [];
      if (!nombres.length || !modulos[proveedor] || pendiente(proveedor)) continue;
      const indice = join(raiz, modulos[proveedor], "index.ts");
      const hay = existsSync(indice) ? exportados(indice) : new Set();
      const faltan = nombres.filter((n) => !hay.has(n));
      if (faltan.length) fallos.push({ proveedor, consumidor: consumidor.id, indice: join(modulos[proveedor], "index.ts"), faltan });
    }
  }
  return fallos;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const fallos = comprobar();
  for (const f of fallos) {
    console.error(`${f.indice} no exporta ${f.faltan.map((n) => `«${n}»`).join(", ")}, que ${f.consumidor} importa de ` +
      `${f.proveedor} según el «## Dependencias» de spec/contextos/${f.consumidor}/contexto.md. Expórtalo con ese ` +
      "nombre y su test (ADR 0044 del harness).");
  }
  process.exit(fallos.length ? 1 : 0);
}
