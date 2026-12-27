// La revisión de seguridad de cada semana (harness#1331, ADR 0100 del harness). Una aplicación se vuelve vulnerable sin
// que nadie cambie su código: basta con que se publique un aviso. El job «revision» de .github/workflows/codeql.yml repite
// sobre la rama los análisis de cada PR, y este script junta lo que encuentran en una sola issue, TITULO:
//   - dependencias: npm audit con las excepciones de .github/diverger/excepciones-sca.json, y las que caducan pronto;
//   - imagen: el informe de Trivy de la imagen construida en el job (TRIVY_JSON);
//   - código: las alertas altas y críticas de CodeQL que siguen abiertas en la rama (las descartadas no cuentan).
// La issue se reescribe cada semana con lo que hay. Si aparece algo que no estaba, se añade un comentario, que es lo que
// avisa a quien la sigue. Cuando las tres revisiones terminan sin nada, se cierra. Un análisis que no ha terminado también
// se avisa: nunca se da por limpio. En otra rama, la issue lleva su nombre, para no tocar la de la rama por defecto.
// Uso: node scripts/analisis-semanal.mjs. Lee TRIVY_JSON, CODEQL (el resultado de su job), RAMA, RAMA_BASE, REPOSITORIO y
// EJECUCION del entorno, y escribe la issue con el gh del runner (GH_TOKEN).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { EXCEPCIONES, ejecutarNpmAudit, evaluar, porCaducar } from "./auditar-dependencias.mjs";

export const TITULO = "Los análisis de seguridad necesitan atención";
const GRAVES = ["high", "critical"];
const PALABRAS = { high: "alta", critical: "crítica" };
// GitHub corta el cuerpo de una issue en 65 536 caracteres.
const MAX_LINEAS = 60;

/** Un texto de fuera en una línea: sin saltos, sin marcas de Markdown que lo saquen de ella y sin menciones. */
function limpio(texto, maximo = 200) {
  return String(texto ?? "").replace(/[\r\n`|<>[\]]+/g, " ").replace(/@(?=\w)/g, "@\u200b").trim().slice(0, maximo);
}

/** Lo que encuentra npm audit con las excepciones de la aplicación, y las que caducan pronto: [{clave, texto}]. */
export function deDependencias(auditoria, fichero, hoy) {
  if (auditoria?.error || typeof auditoria?.vulnerabilities !== "object" || auditoria.vulnerabilities === null) {
    throw new Error(auditoria?.error?.summary ?? "npm audit no ha dado un resultado");
  }
  // La clave es el texto sin fechas ni espacios: la misma excepción a punto de caducar no es una novedad cada semana.
  return [...evaluar(auditoria, fichero, hoy).errores, ...porCaducar(fichero, hoy)]
    .map((texto) => ({ clave: /GHSA(-[0-9a-z]{4}){3}/.exec(texto)?.[0] ?? limpio(texto, 80), texto: limpio(texto, 500) }));
}

/** Las vulnerabilidades altas y críticas con corrección del informe JSON de Trivy, una por identificador y paquete. */
export function deImagen(informe) {
  if (typeof informe !== "object" || informe === null || !("SchemaVersion" in informe)) {
    throw new Error("el informe de Trivy no se puede leer");
  }
  const vistas = new Map();
  for (const v of (informe.Results ?? []).flatMap((r) => r?.Vulnerabilities ?? [])) {
    const gravedad = String(v?.Severity ?? "").toLowerCase();
    if (!GRAVES.includes(gravedad) || !v.FixedVersion) continue;
    const clave = `${limpio(v.VulnerabilityID, 60)} ${limpio(v.PkgName, 100)}`;
    vistas.set(clave, { clave, texto: `Vulnerabilidad ${PALABRAS[gravedad]}: \`${limpio(v.PkgName, 100)}\` ${limpio(v.InstalledVersion, 60)} ` +
      `(${limpio(v.VulnerabilityID, 60)}): ${limpio(v.Title)}. La corrige la ${limpio(v.FixedVersion, 100)}` });
  }
  return [...vistas.values()].sort((a, b) => a.clave.localeCompare(b.clave));
}

/** Las alertas altas y críticas de CodeQL, de la respuesta de la API. */
export function deCodigo(alertas) {
  if (!Array.isArray(alertas)) throw new Error("GitHub no ha dado la lista de alertas");
  return alertas.filter((a) => GRAVES.includes(a?.rule?.security_severity_level)).map((a) => {
    const lugar = a.most_recent_instance?.location ?? {};
    return { clave: `CodeQL #${Number(a.number)}`, texto: `CodeQL #${Number(a.number)}, gravedad ${PALABRAS[a.rule.security_severity_level]}: ` +
      `${limpio(a.rule.description)}, en \`${limpio(lugar.path, 200)}:${Number(lugar.start_line) || "?"}\` (${limpio(a.html_url, 300)})` };
  });
}

const APARTADOS = [
  ["dependencias", "Dependencias (npm audit)", "Actualiza la dependencia. Si no hay versión corregida, añade o renueva su excepción, con el motivo, en " +
    `\`${EXCEPCIONES}\` (ADR 0072 del harness).`],
  ["imagen", "Imagen del contenedor (Trivy)", "Si es una dependencia de npm, se corrige como en el apartado anterior. Las demás suelen corregirse al construir la imagen otra vez, con la imagen base y los parches de hoy: vuelve a lanzar " +
    "`ci` en la rama por defecto, que construye y despliega. Si sigue saliendo, cambia la versión en el `Dockerfile`."],
  ["codigo", "Código (CodeQL)", "Corrige el código empezando por un test que lo reproduzca, o descarta la alerta con su motivo en la pestaña Security."],
];

/** El cuerpo de la issue. resultados: {dependencias, imagen, codigo}, cada uno {hallazgos} o {error}. */
export function cuerpo({ resultados, hoy, rama, ejecucion }) {
  const lineas = [
    `Revisión del ${hoy} sobre la rama \`${limpio(rama, 200)}\` (${limpio(ejecucion, 300)}). Son los mismos análisis de cada PR, repetidos aunque nadie cambie el código.`,
    "",
  ];
  for (const [id, titulo, remedio] of APARTADOS) {
    const { hallazgos = [], error } = resultados[id];
    lineas.push(`## ${titulo}`, "");
    if (error) {
      lineas.push(`No se ha podido hacer: ${limpio(error, 300)}. Mira la ejecución.`, "");
    } else if (!hallazgos.length) {
      lineas.push("Sin avisos altos ni críticos.", "");
    } else {
      lineas.push(...hallazgos.slice(0, MAX_LINEAS).map((h) => `- ${h.texto}`));
      if (hallazgos.length > MAX_LINEAS) lineas.push(`- Y ${hallazgos.length - MAX_LINEAS} más.`);
      lineas.push("", remedio, "");
    }
  }
  const claves = APARTADOS.flatMap(([id]) => resultados[id].error ? [`error ${id}`] : resultados[id].hallazgos.map((h) => h.clave));
  lineas.push("Esta issue la reescribe cada semana `.github/workflows/codeql.yml` y se cierra sola cuando no queda nada (ADR 0100 del harness).",
    "", `<!-- hallazgos: ${JSON.stringify(claves).replace(/--+/g, "-")} -->`);
  return lineas.join("\n");
}

/** Las claves que guardó en el cuerpo la revisión anterior. */
export function clavesDe(texto) {
  try {
    const claves = JSON.parse(/<!-- hallazgos: (\[.*\]) -->/.exec(String(texto ?? ""))?.[1] ?? "[]");
    return Array.isArray(claves) ? claves : [];
  } catch {
    return [];
  }
}

/** Abre, reescribe o cierra la issue. Solo mira las que abrió GitHub Actions: en un repositorio público, otra persona
 * puede abrir una con el mismo título. Con la API y no con «gh issue list --app github-actions», que no encuentra
 * ninguna: cada revisión abría otra issue y no cerraba la anterior. La API da también las PR, que no cuentan. */
export function publicar({ titulo, texto, limpia, repositorio, gh }) {
  const consulta = `repos/${repositorio}/issues?state=open&creator=${encodeURIComponent("github-actions[bot]")}&per_page=100`;
  const abiertas = JSON.parse(gh(["api", "--paginate", "--slurp", consulta])).flat();
  const issue = abiertas.find((i) => i.title === titulo && !i.pull_request);
  if (!issue) {
    if (limpia) return { issue: null, accion: "ninguna" };
    const url = gh(["issue", "create", "--title", titulo, "--body", texto]).trim();
    return { issue: Number(url.split("/").pop()) || null, accion: "abierta" };
  }
  const numero = String(issue.number);
  gh(["issue", "edit", numero, "--body", texto]);
  if (limpia) {
    gh(["issue", "close", numero, "--comment", "La última revisión no encuentra ningún aviso alto ni crítico."]);
    return { issue: issue.number, accion: "cerrada" };
  }
  const antes = new Set(clavesDe(issue.body));
  const nuevas = clavesDe(texto).filter((c) => !antes.has(c));
  if (nuevas.length) {
    gh(["issue", "comment", numero, "--body", `Nuevo en la última revisión: ${nuevas.slice(0, MAX_LINEAS).map((c) => limpio(c)).join(", ")}. El detalle está en la descripción.`]);
  }
  return { issue: issue.number, accion: "actualizada" };
}

function ghDelRunner(argumentos) {
  return execFileSync("gh", argumentos, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** Un análisis que falla se avisa y no impide los otros dos. */
function intentar(analisis) {
  try {
    return { hallazgos: analisis() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export function principal({ entorno = process.env, gh = ghDelRunner, auditar = ejecutarNpmAudit,
  leer = (ruta) => readFileSync(ruta, "utf8") } = {}) {
  const hoy = entorno.AUDITORIA_HOY || new Date().toISOString().slice(0, 10);
  const { RAMA: rama = "", RAMA_BASE: base = "", REPOSITORIO: repositorio = "", EJECUCION: ejecucion = "" } = entorno;
  const resultados = {
    dependencias: intentar(() => deDependencias(JSON.parse(auditar()), JSON.parse(leer(EXCEPCIONES)), hoy)),
    imagen: intentar(() => deImagen(JSON.parse(leer(entorno.TRIVY_JSON ?? "")))),
    codigo: intentar(() => {
      // Si CodeQL no ha terminado bien, las alertas abiertas son las de antes: no dicen que hoy no haya nada.
      if (entorno.CODEQL !== "success") throw new Error("CodeQL no ha terminado bien");
      const consulta = `repos/${repositorio}/code-scanning/alerts?state=open&tool_name=CodeQL&per_page=100&ref=${encodeURIComponent(`refs/heads/${rama}`)}`;
      return deCodigo(JSON.parse(gh(["api", "--paginate", "--slurp", consulta])).flat());
    }),
  };
  const limpia = Object.values(resultados).every((r) => !r.error && !r.hallazgos.length);
  const titulo = rama === base ? TITULO : `${TITULO} (rama ${limpio(rama, 100)})`;
  return publicar({ titulo, texto: cuerpo({ resultados, hoy, rama, ejecucion }), limpia, repositorio, gh });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { issue, accion } = principal();
    console.log(issue ? `Issue #${issue} ${accion}.` : "Sin avisos altos ni críticos: no hay nada que avisar.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
