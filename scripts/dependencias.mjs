// Avisos de las dependencias de una aplicación en mantenimiento (harness#1100, ADR 0100 del harness). Lo lanza
// .github/workflows/dependencias.yml:
//   - ci-roto: el CI de una PR de Dependabot ha fallado. Abre la issue TITULO_CI o, si ya está abierta, la alimenta con
//     un comentario, para que alguien corrija la PR o la cierre. Lee PRS (los pull_requests de la ejecución, en JSON),
//     RAMA y EJECUCION (su enlace) del entorno.
//   - auditoria: la revisión semanal. Ejecuta npm audit con las excepciones de .github/diverger/excepciones-sca.json y,
//     si algo pondría el CI en rojo o una excepción caduca en pocos días, abre o alimenta la issue TITULO_AUDITORIA.
//   - aplazada: una persona ha cerrado sin integrar una PR de Dependabot. La actualización no desaparece: queda como
//     una tarea, una issue «Actualización aplazada: …» con apartados fijos (qué está por debajo, por qué se aplaza, su
//     valoración, cuándo se retoma y cómo se cierra), con los datos que se pueden sacar solos: las versiones y los
//     avisos de npm audit del paquete. Quien cerró la PR completa el motivo y la valoración (harness#1466). Lee PR,
//     TITULO, URL y QUIEN del entorno.
//   - estado: cada semana, la issue fija TITULO_ESTADO con todo lo que está por debajo de su última versión (npm
//     outdated) y todos los avisos de npm audit, de cualquier gravedad, cada uno con su tarea de aplazamiento si la
//     tiene. Informa y no bloquea: la barrera de los avisos altos sigue en el CI (ADR 0072 del harness).
// Las issues se escriben con el gh del runner y el GITHUB_TOKEN del job (GH_TOKEN). Nada de lo que viene de la PR se
// interpola en una orden: va como argumento.
import { execFileSync } from "node:child_process";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { EXCEPCIONES, ejecutarNpmAudit, evaluar, porCaducar } from "./auditar-dependencias.mjs";

export const TITULO_CI = "Una actualización de dependencias rompe el CI";
export const TITULO_AUDITORIA = "La auditoría de dependencias necesita atención";
export const TITULO_ESTADO = "Estado de las dependencias";
export const PREFIJO_APLAZADA = "Actualización aplazada: ";
export const ETIQUETA = "dependencies";
const MAX_LINEAS = 30;
const MAX_FILAS = 200;
const GRAVEDADES = ["critical", "high", "moderate", "low", "info"];
const PALABRAS = { critical: "crítica", high: "alta", moderate: "moderada", low: "baja", info: "informativa" };

/** El texto de una celda o de una línea: sin saltos ni barras que rompan la tabla, y corto. */
function limpio(texto, maximo = 200) {
  return String(texto ?? "").replace(/[\r\n|`]+/g, " ").trim().slice(0, maximo);
}

/** Paquete y versiones de una PR de Dependabot por su título, o null si es la de un grupo. */
export function actualizacionDeTitulo(titulo) {
  const m = /\bbump (\S+) from (\S+) to (\S+)/i.exec(String(titulo ?? ""));
  return m ? { paquete: m[1], desde: m[2], hasta: m[3] } : null;
}

/** El salto entre dos versiones: mayor, menor o parche. */
export function salto(desde, hasta) {
  const a = String(desde ?? "").replace(/^[^0-9]*/, "").split(".").map(Number);
  const b = String(hasta ?? "").replace(/^[^0-9]*/, "").split(".").map(Number);
  if (a[0] !== b[0]) return "mayor";
  if (a[1] !== b[1]) return "menor";
  return "parche";
}

/** Los avisos de npm audit de cada paquete: {paquete: [{gravedad, titulo, url}]}, solo los que tienen detalle. */
export function avisosPorPaquete(auditoria) {
  const resultado = {};
  const vulnerabilidades = auditoria?.vulnerabilities;
  if (typeof vulnerabilidades !== "object" || vulnerabilidades === null) return resultado;
  for (const [paquete, v] of Object.entries(vulnerabilidades)) {
    const propios = (Array.isArray(v?.via) ? v.via : []).filter((x) => x && typeof x === "object")
      .map((x) => ({ gravedad: String(x.severity ?? v.severity ?? "info"), titulo: limpio(x.title), url: limpio(x.url, 300) }));
    const lista = propios.length ? propios : [{ gravedad: String(v?.severity ?? "info"), titulo: "por una dependencia suya", url: "" }];
    resultado[paquete] = lista;
  }
  return resultado;
}

function enPalabras(gravedad) {
  return PALABRAS[gravedad] ?? gravedad;
}

/** El texto de la tarea de una actualización aplazada. */
export function cuerpoAplazada({ pr, titulo, url, quien, avisos }) {
  const act = actualizacionDeTitulo(titulo);
  const que = act
    ? `\`${limpio(act.paquete)}\` está en la ${limpio(act.desde, 40)}, y Dependabot propuso la ${limpio(act.hasta, 40)} (salto ${salto(act.desde, act.hasta)}).`
    : `Dependabot propuso «${limpio(titulo)}».`;
  const lista = (avisos ?? []).map((a) => `  - ${enPalabras(a.gravedad)}: ${a.titulo}${a.url ? ` (${a.url})` : ""}`);
  return [
    "## Qué está por debajo",
    "",
    `${que} La PR #${Number(pr) || "?"} (${limpio(url, 300)}) se cerró sin integrar${quien ? `, la cerró @${limpio(quien, 40)}` : ""}. Al cerrarla, Dependabot deja de proponer esa versión: esta issue es lo que queda de ella.`,
    "",
    "## Por qué se aplaza",
    "",
    "Por completar por quien cerró la PR: qué falla o qué falta para poder actualizar (por ejemplo, otra dependencia que todavía no admite la versión nueva).",
    "",
    "## Valoración",
    "",
    lista.length
      ? `- **Vulnerabilidades de la versión actual,** según npm audit:\n${lista.join("\n")}`
      : "- **Vulnerabilidades de la versión actual:** npm audit no conoce ninguna hoy.",
    "- **Fin de soporte de la versión actual:** por completar.",
    "- **Riesgo de no actualizar y esfuerzo previsto:** por completar.",
    "",
    "## Cuándo se retoma",
    "",
    "Por completar: la condición o la fecha en que se vuelve a intentar. La revisión semanal de las dependencias enlaza esta issue mientras siga abierta.",
    "",
    "## Cómo se cierra",
    "",
    "Con la PR que hace la actualización y el CI en verde, o explicando por qué ya no hace falta.",
    "",
    "Esta issue la abre `.github/workflows/dependencias.yml` al cerrarse sin integrar una PR de Dependabot (ADR 0100 del harness).",
  ].join("\n");
}

/** Las filas de npm outdated --json: [{paquete, actual, deseada, ultima, salto}], ordenadas por paquete. */
export function desactualizadas(outdated) {
  if (typeof outdated !== "object" || outdated === null) return [];
  return Object.entries(outdated).map(([paquete, v]) => ({
    paquete, actual: limpio(v?.current ?? "sin instalar", 40), deseada: limpio(v?.wanted, 40), ultima: limpio(v?.latest, 40),
    salto: v?.current ? salto(v.current, v.latest) : "—",
  })).sort((a, b) => a.paquete.localeCompare(b.paquete));
}

/** La tarea de aplazamiento abierta de un paquete, por el título. */
function tareaDe(paquete, aplazadas) {
  return (aplazadas ?? []).find((i) => String(i.title).startsWith(`${PREFIJO_APLAZADA}${paquete} `));
}

/** El cuerpo de la issue fija del estado de las dependencias. */
export function cuerpoEstado({ hoy, filas, avisos, aplazadas, errores = [] }) {
  const peor = (lista) => GRAVEDADES.find((g) => lista.some((a) => a.gravedad === g)) ?? "";
  const tarea = (paquete) => {
    const t = tareaDe(paquete, aplazadas);
    return t ? `#${t.number}` : "";
  };
  const lineas = [
    `Revisión del ${hoy}. Esta issue la reescribe cada semana \`.github/workflows/dependencias.yml\` (ADR 0100 del harness). Informa y no bloquea: el CI solo falla con un aviso alto o crítico sin excepción (ADR 0072).`,
    "",
  ];
  if (errores.length) lineas.push(...errores.map((e) => `> ${limpio(e, 300)}`), "");
  lineas.push("## Por debajo de su última versión", "");
  if (!filas.length) {
    lineas.push("Todas las dependencias directas están en su última versión.");
  } else {
    lineas.push("| Paquete | Actual | Admitida | Última | Salto | Avisos | Tarea |", "|---|---|---|---|---|---|---|");
    for (const f of filas.slice(0, MAX_FILAS)) {
      const a = avisos[f.paquete] ?? [];
      lineas.push(`| \`${limpio(f.paquete, 100)}\` | ${f.actual} | ${f.deseada} | ${f.ultima} | ${f.salto} | ${a.length ? enPalabras(peor(a)) : ""} | ${tarea(f.paquete)} |`);
    }
    if (filas.length > MAX_FILAS) lineas.push("", `Y ${filas.length - MAX_FILAS} más.`);
    lineas.push("", "«Admitida» es la más nueva que permite `package.json`: hasta ella, Dependabot la trae en su PR semanal. Un salto mayor necesita una decisión: o se actualiza, o se aplaza con su tarea.");
  }
  lineas.push("", "## Avisos de npm audit", "");
  const paquetes = Object.keys(avisos).sort();
  if (!paquetes.length) {
    lineas.push("npm audit no conoce ningún aviso.");
  } else {
    lineas.push("| Paquete | Gravedad | Aviso | Tarea |", "|---|---|---|---|");
    for (const p of paquetes.slice(0, MAX_FILAS)) {
      for (const a of avisos[p]) {
        lineas.push(`| \`${limpio(p, 100)}\` | ${enPalabras(a.gravedad)} | ${a.url ? `[${a.titulo}](${a.url})` : a.titulo} | ${tarea(p)} |`);
      }
    }
  }
  const huerfanas = (aplazadas ?? []).filter((i) => !filas.some((f) => String(i.title).startsWith(`${PREFIJO_APLAZADA}${f.paquete} `)));
  if (huerfanas.length) {
    lineas.push("", "## Tareas de aplazamiento abiertas", "",
      ...huerfanas.map((i) => `- #${i.number} ${limpio(i.title)}`),
      "", "Las que ya no salen arriba quizá estén hechas: revísalas y ciérralas.");
  }
  return lineas.join("\n");
}

/** Crea la issue con la etiqueta o, si la etiqueta no existe en el repositorio, sin ella. */
function crearIssue(gh, titulo, cuerpo, etiqueta) {
  if (etiqueta) {
    try {
      return gh(["issue", "create", "--title", titulo, "--body", cuerpo, "--label", etiqueta]);
    } catch {
      // Sin la etiqueta en el repositorio, gh no crea la issue.
    }
  }
  return gh(["issue", "create", "--title", titulo, "--body", cuerpo]);
}

function abiertasCon(gh, texto) {
  return JSON.parse(gh(["issue", "list", "--state", "open", "--search", `${texto} in:title`,
    "--json", "number,title", "--limit", "100"]) || "[]");
}

/** El texto de la issue o del comentario cuando falla el CI de una PR de Dependabot. */
export function cuerpoCiRoto({ prs, rama, ejecucion }) {
  const numeros = (Array.isArray(prs) ? prs : []).map((pr) => Number(pr?.number)).filter((n) => Number.isInteger(n) && n > 0);
  const cuales = numeros.length ? numeros.map((n) => `#${n}`).join(", ") : `la de la rama \`${String(rama ?? "").slice(0, 200)}\``;
  return [
    `El CI de la PR de Dependabot ${cuales} ha fallado: ${ejecucion}.`,
    "",
    "Una actualización de dependencias que no pasa el CI no se integra. Mira qué comprobación falla en la ejecución:",
    "- si la actualización rompe el código, corrígelo en la rama de la PR, empezando por un test que lo reproduzca;",
    "- si la versión nueva no se puede usar todavía, cierra la PR, y Dependabot no la vuelve a proponer.",
    "",
    "Esta issue la abre `.github/workflows/dependencias.yml`. Cada fallo nuevo de una PR de Dependabot se añade aquí como comentario.",
  ].join("\n");
}

/** El texto de la revisión semanal, o null si no hay nada que avisar. */
export function cuerpoAuditoria({ errores, porCaducar: caducan, hoy }) {
  const lineas = [...(errores ?? []), ...(caducan ?? [])];
  if (!lineas.length) return null;
  const mostradas = lineas.slice(0, MAX_LINEAS).map((l) => `- ${l}`);
  if (lineas.length > MAX_LINEAS) mostradas.push(`- Y ${lineas.length - MAX_LINEAS} más.`);
  return [
    `La revisión de las dependencias del ${hoy} ha encontrado esto:`,
    "",
    ...mostradas,
    "",
    "Si no se arregla, el CI de la próxima PR se pondrá en rojo. Actualiza la dependencia o, si no hay versión corregida, " +
      `renueva la excepción con su motivo en \`${EXCEPCIONES}\` (ADR 0072 del harness).`,
    "",
    "Esta issue la abre `.github/workflows/dependencias.yml` cada semana. Si sigue abierta, cada revisión se añade aquí como comentario.",
  ].join("\n");
}

/** Abre la issue con ese título o, si ya hay una abierta con el mismo título, le añade el texto como comentario. */
export function avisar({ titulo, cuerpo, gh, etiqueta }) {
  const abiertas = JSON.parse(gh(["issue", "list", "--state", "open", "--search", `${titulo} in:title`,
    "--json", "number,title", "--limit", "50"]) || "[]");
  const misma = abiertas.find((issue) => issue.title === titulo);
  if (misma) {
    gh(["issue", "comment", String(misma.number), "--body", cuerpo]);
    return { issue: misma.number, nueva: false };
  }
  const url = crearIssue(gh, titulo, cuerpo, etiqueta).trim();
  return { issue: Number(url.split("/").pop()) || null, nueva: true };
}

/** Reescribe la issue con ese título, o la abre si no la hay. */
export function reescribir({ titulo, cuerpo, gh }) {
  const misma = abiertasCon(gh, titulo).find((issue) => issue.title === titulo);
  if (misma) {
    gh(["issue", "edit", String(misma.number), "--body", cuerpo]);
    return { issue: misma.number, nueva: false };
  }
  const url = crearIssue(gh, titulo, cuerpo, ETIQUETA).trim();
  return { issue: Number(url.split("/").pop()) || null, nueva: true };
}

/** La salida de `npm outdated --json`. npm termina con 1 cuando hay algo desactualizado, así que su código no se mira. */
export function ejecutarNpmOutdated() {
  const opciones = { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  const r = process.platform === "win32"
    ? spawnSync("npm outdated --json", { ...opciones, shell: true })
    : spawnSync("npm", ["outdated", "--json"], opciones);
  if (r.error) throw new Error(`npm outdated no se ha podido ejecutar: ${r.error.message}`);
  return r.stdout || "{}";
}

function ghDelRunner(argumentos) {
  return execFileSync("gh", argumentos, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

export function principal(modo, { entorno = process.env, gh = ghDelRunner, auditar = ejecutarNpmAudit,
  leer = (ruta) => readFileSync(ruta, "utf8"), anticuadas = ejecutarNpmOutdated } = {}) {
  if (modo === "aplazada") {
    const titulo = String(entorno.TITULO ?? "");
    const act = actualizacionDeTitulo(titulo);
    let avisos;
    try {
      avisos = act ? (avisosPorPaquete(JSON.parse(auditar()))[act.paquete] ?? []) : [];
    } catch {
      // Sin auditoría, la tarea se abre igual: la valoración la completa quien cerró la PR.
      avisos = [];
    }
    const nombre = act ? `${limpio(act.paquete, 100)} ${limpio(act.desde, 40)} → ${limpio(act.hasta, 40)}` : limpio(titulo, 150);
    const cuerpo = cuerpoAplazada({ pr: entorno.PR, titulo, url: entorno.URL, quien: entorno.QUIEN, avisos });
    return avisar({ titulo: `${PREFIJO_APLAZADA}${nombre}`, cuerpo, gh, etiqueta: ETIQUETA });
  }
  if (modo === "estado") {
    const hoy = entorno.AUDITORIA_HOY || new Date().toISOString().slice(0, 10);
    const errores = [];
    let avisos = {};
    let filas = [];
    try {
      const auditoria = JSON.parse(auditar());
      if (auditoria?.error) errores.push(`npm audit no ha dado un resultado: ${limpio(auditoria.error.summary)}`);
      avisos = avisosPorPaquete(auditoria);
    } catch {
      errores.push("npm audit no ha dado un resultado que se pueda leer.");
    }
    try {
      filas = desactualizadas(JSON.parse(anticuadas()));
    } catch {
      errores.push("npm outdated no ha dado un resultado que se pueda leer.");
    }
    const aplazadas = abiertasCon(gh, PREFIJO_APLAZADA.trim()).filter((i) => String(i.title).startsWith(PREFIJO_APLAZADA));
    return reescribir({ titulo: TITULO_ESTADO, cuerpo: cuerpoEstado({ hoy, filas, avisos, aplazadas, errores }), gh });
  }
  if (modo === "ci-roto") {
    let prs;
    try {
      prs = JSON.parse(entorno.PRS || "[]");
    } catch {
      prs = [];
    }
    return avisar({ titulo: TITULO_CI, cuerpo: cuerpoCiRoto({ prs, rama: entorno.RAMA, ejecucion: entorno.EJECUCION }), gh });
  }
  if (modo === "auditoria") {
    const hoy = entorno.AUDITORIA_HOY || new Date().toISOString().slice(0, 10);
    const auditoria = JSON.parse(auditar());
    const errores = [];
    let fichero = { excepciones: [] };
    if (auditoria?.error || typeof auditoria?.vulnerabilities !== "object" || auditoria.vulnerabilities === null) {
      errores.push(`No se ha podido auditar las dependencias: ${auditoria?.error?.summary ?? "npm audit no dio un resultado"}`);
    } else {
      try {
        fichero = JSON.parse(leer(EXCEPCIONES));
      } catch {
        errores.push(`No se puede leer ${EXCEPCIONES}, o no es un JSON válido`);
      }
      if (!errores.length) errores.push(...evaluar(auditoria, fichero, hoy).errores);
    }
    const cuerpo = cuerpoAuditoria({ errores, porCaducar: porCaducar(fichero, hoy), hoy });
    return cuerpo ? avisar({ titulo: TITULO_AUDITORIA, cuerpo, gh }) : { issue: null, nueva: false };
  }
  throw new Error(`Modo desconocido: ${modo}. Usa ci-roto, auditoria, aplazada o estado.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const resultado = principal(process.argv[2]);
    console.log(resultado.issue ? `Issue #${resultado.issue}${resultado.nueva ? " abierta" : " alimentada"}.` : "Nada que avisar.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
