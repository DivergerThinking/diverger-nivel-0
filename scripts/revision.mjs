// La revisión de la PR de una tarea construida en la sesión de una persona (harness#1503, ADR 0008 del harness).
// El worker del modo desatendido revisa su cambio antes de abrir la PR y publica la aprobación en el commit. La sesión
// no puede: la aprobación solo vale si la publica github-actions[bot] (scripts/revisor.mjs). Lo hace por ella el
// workflow diverger-revision.yml, siempre desde la rama base, con el mismo Auditor de seguridad y el mismo revisor.
//
//   node scripts/revision.mjs preparar <carpeta>   Comprueba la PR y deja en <carpeta> un worktree con su cambio sin
//                                                  commit, como lo tiene el worker cuando lo revisan.
//   node scripts/revision.mjs publicar             Publica el veredicto: aprobado, el estado revisor-codigo y otra
//                                                  pasada del job «revisor»; bloqueado, el motivo, y cierra la PR.
//
// Nada de la PR se ejecuta: solo se leen sus ficheros. Los datos de la API se validan antes de usarlos.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CONTEXTO, tareaDeLaPR } from "./revisor.mjs";
import { ramaDelWorker } from "./trailers.mjs";

const SHA = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
/** Lo que ve la sesión de /diverger:run para saber qué corregir: el núcleo busca esta marca en la PR cerrada. */
export const marca = (veredicto, sha) => `<!-- diverger:revision=${veredicto};sha=${sha} -->`;

/** El motivo por el que la PR no se puede revisar, o "" si se puede. base es la carpeta con la rama base. */
export function noRevisable(pr, { repo, rama, base = process.cwd() }) {
  if (pr?.state !== "open") return "la PR no está abierta";
  if (pr.head?.repo?.full_name !== repo) return "la PR viene de otro repositorio";
  if (pr.base?.ref !== rama) return `la PR no va contra ${rama}`;
  if (!SHA.test(pr.head?.sha ?? "")) return "GitHub no ha dado su último commit";
  if (tareaDeLaPR(pr.head.ref, base).tareas.length === 0) return "no es la PR de una tarea del plan: no necesita esta revisión";
  return "";
}

/**
 * Los cambios de la PR que el revisor no vería o no debe leer, de `git diff --raw -z --no-renames`. Solo valen las rutas
 * que puede escribir un worker y el fichero de su tarea, y solo ficheros normales: un enlace simbólico podría llevar al
 * revisor a leer algo del runner.
 */
export function cambiosNoAdmitidos(crudo, ficheroTarea) {
  const partes = crudo.split("\0").filter(Boolean);
  const fuera = [];
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const modo = partes[i].split(" ")[1];
    const ruta = partes[i + 1];
    const admitida = ruta === ficheroTarea || ruta === "app/contextos.ts" || /^(src|web)\//.test(ruta);
    if (!admitida || !["000000", "100644", "100755"].includes(modo)) fuera.push(ruta);
  }
  return fuera;
}

/** aprueba, bloquea o ninguno, de los veredictos del Auditor (comentar o bloquear) y del revisor (aprueba o bloquea). */
export function veredictoFinal(auditor, revisor) {
  if (auditor === "bloquear" || revisor === "bloquea") return "bloquea";
  return auditor === "comentar" && revisor === "aprueba" ? "aprueba" : "ninguno";
}

/** El texto de un modelo que ha leído el código de la PR, en un bloque con una valla más larga que las suyas. */
export function bloque(texto) {
  const largo = Math.max(3, ...[...texto.matchAll(/`+/g)].map((m) => m[0].length + 1));
  const valla = "`".repeat(largo);
  return `${valla}text\n${texto.trimEnd()}\n${valla}`;
}

export function comentario(veredicto, { sha, informe, coste, ejecucion }) {
  const titulo = {
    aprueba: "**Revisión de la tarea: aprobada.** El Auditor de seguridad no encuentra nada explotable y el revisor de código la aprueba. La PR se integra sola cuando las comprobaciones pasen.",
    bloquea: "**Revisión de la tarea: bloqueada.** La PR se cierra sin integrar. Al repetir `/diverger:run`, un worker la vuelve a construir con este motivo.",
    ninguno: "**Revisión de la tarea: sin veredicto.** La PR sigue abierta y no se integra. Al repetir `/diverger:run` se vuelve a revisar.",
  }[veredicto];
  const pie = `Commit ${sha}. Coste de la revisión: ${coste} USD. Job: ${ejecucion}`;
  return [marca(veredicto, sha), titulo, ...(informe.trim() ? [bloque(informe)] : []), pie].join("\n\n");
}

/** La última ejecución de ci.yml en la PR para ese commit, de la respuesta de /actions/runs. */
export function ejecucionDelCI(respuesta) {
  return (respuesta?.workflow_runs ?? [])
    .filter((r) => r.path?.split("@")[0] === ".github/workflows/ci.yml" && r.event === "pull_request")
    .sort((a, b) => b.id - a.id)[0];
}

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const api = (ruta) => JSON.parse(gh("api", ruta));
const pausa = (ms) => new Promise((fin) => setTimeout(fin, ms));

/**
 * Repite el job «revisor», que falló al abrirse la PR porque la aprobación aún no estaba. GitHub no deja repetir un job
 * mientras su ejecución sigue, así que se espera a que acabe.
 */
export async function repetirRevisor({ repo, sha, leer = api, repetir = (ruta) => gh("api", "-X", "POST", ruta), esperar = pausa, vueltas = 80 }) {
  for (let i = 0; i < vueltas; i += 1) {
    const ejecucion = ejecucionDelCI(leer(`repos/${repo}/actions/runs?head_sha=${sha}&event=pull_request&per_page=100`));
    if (ejecucion?.status === "completed") {
      const { jobs = [] } = leer(`repos/${repo}/actions/runs/${ejecucion.id}/jobs?filter=latest&per_page=100`);
      const job = jobs.find((j) => j.name === "revisor");
      if (!job) return "sin-job";
      if (job.conclusion === "success") return "en-verde";
      repetir(`repos/${repo}/actions/jobs/${job.id}/rerun`);
      return "repetido";
    }
    await esperar(15_000);
  }
  return "sin-acabar";
}

function preparar(carpeta) {
  const { REPO: repo = "", PR_NUMERO: numero = "", RAMA_BASE: rama = "", GH_TOKEN: token = "" } = process.env;
  if (!REPO.test(repo) || !/^[1-9][0-9]{0,9}$/.test(numero)) throw new Error("el repositorio o el número de la PR no son válidos");
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const pr = api(`repos/${repo}/pulls/${numero}`);
  const motivo = noRevisable(pr, { repo, rama });
  if (motivo) throw new Error(motivo);
  const { iniciativa, tarea } = ramaDelWorker(pr.head.ref);
  const fichero = `.diverger/${iniciativa}/tasks/${tarea}.json`;
  const { sha } = pr.head;
  // El checkout no guarda credenciales: el token va solo en el entorno de esta orden, no en la configuración de git.
  const n = Number(process.env.GIT_CONFIG_COUNT ?? 0);
  execFileSync("git", ["fetch", "--quiet", "--no-tags", "origin", `refs/pull/${numero}/head`], { stdio: "inherit", env: {
    ...process.env, GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: "http.https://github.com/.extraheader",
    [`GIT_CONFIG_VALUE_${n}`]: `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}` } });
  if (git("rev-parse", "FETCH_HEAD").trim() !== sha) throw new Error("la PR ha cambiado mientras se preparaba: vuelve a lanzar la revisión");
  const base = git("merge-base", "HEAD", sha).trim();
  const fuera = cambiosNoAdmitidos(git("diff", "--raw", "-z", "--no-renames", "--abbrev=40", base, sha), fichero);
  if (fuera.length > 0) {
    throw new Error(`la PR cambia lo que un worker no puede cambiar, y el revisor no lo vería: ${JSON.stringify(fuera.slice(0, 10))}`);
  }
  // El cambio, sin commit sobre la base de la PR; la tarea, la de la base: la PR no decide con qué criterios se la juzga.
  git("worktree", "add", "--quiet", "--detach", carpeta, sha);
  git("-C", carpeta, "reset", "--quiet", "--soft", base);
  git("-C", carpeta, "checkout", "--quiet", base, "--", fichero);
  appendFileSync(process.env.GITHUB_OUTPUT, `sha=${sha}\niniciativa=${iniciativa}\ntarea=${tarea}\nfichero=${fichero}\n`);
  console.log(`Se revisa el commit ${sha} de la tarea ${tarea}`);
}

async function publicar() {
  const { REPO: repo = "", PR_NUMERO: numero = "", SHA: sha = "", TAREA: tarea = "", AUDITOR, REVISOR, INFORME = "",
    COSTE = "0", EJECUCION: ejecucion = "" } = process.env;
  if (!REPO.test(repo) || !SHA.test(sha) || !/^[1-9][0-9]{0,9}$/.test(numero)) throw new Error("los datos de la PR no son válidos");
  const veredicto = veredictoFinal(AUDITOR, REVISOR);
  const coste = /^[0-9]+(\.[0-9]+)?$/.test(COSTE) ? Number(COSTE).toFixed(2) : "?";
  const estado = (state, description) => gh("api", "-X", "POST", `repos/${repo}/statuses/${sha}`, "-f", `state=${state}`,
    "-f", `context=${CONTEXTO}`, "-f", `description=${description}`, "-f", `target_url=${ejecucion}`);
  const comentar = () => gh("api", "-X", "POST", `repos/${repo}/issues/${numero}/comments`,
    "-f", `body=${comentario(veredicto, { sha, informe: INFORME, coste, ejecucion })}`);
  if (veredicto === "aprueba") {
    estado("success", `El revisor de código aprueba el cambio de ${tarea}`);
    comentar();
    const repeticion = await repetirRevisor({ repo, sha });
    if (repeticion === "sin-acabar" || repeticion === "sin-job") {
      throw new Error("la aprobación está publicada, pero el job «revisor» del CI no se ha podido repetir: repítelo a mano en la PR");
    }
    console.log("Aprobada: la PR se integra cuando el CI esté en verde.");
    return;
  }
  if (veredicto === "ninguno") {
    comentar();
    throw new Error("la revisión no ha dado veredicto: la PR no se integra");
  }
  estado("failure", `La revisión bloquea el cambio de ${tarea}`);
  comentar();
  // Solo se cierra si sigue siendo lo que se ha revisado: otro commit necesita su propia revisión.
  const pr = api(`repos/${repo}/pulls/${numero}`);
  if (pr.state === "open" && pr.head?.sha === sha) gh("api", "-X", "PATCH", `repos/${repo}/pulls/${numero}`, "-f", "state=closed");
  console.log("Bloqueada: la PR queda cerrada con el motivo.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    if (process.argv[2] === "preparar" && process.argv[3]) preparar(process.argv[3]);
    else if (process.argv[2] === "publicar") await publicar();
    else throw new Error("uso: revision.mjs preparar <carpeta> | publicar");
  } catch (error) {
    console.error(`::error::Revisión de la PR: ${String(error.message).replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`);
    process.exit(1);
  }
}
