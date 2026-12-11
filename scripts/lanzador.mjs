// Quién lanzó una ejecución del harness (EN-OPS-06, RQ.066, ADR 0008 del harness). Lo dice GitHub, no
// el modelo: es quien lanzó el job del worker o, si lo lanzó el bucle con una cuenta de GitHub App, quien
// lanzó ese bucle. Si el bucle lo lanzó diverger-plan.yml al integrarse la PR del plan (harness#711), es
// quien subió la rama del plan. Lo usan el worker, para los trailers de su commit, y el CI, para comprobarlos.
// Uso: node scripts/lanzador.mjs <id del job del worker> <iniciativa>. Escribe en JSON
// { login, id, nombre, ejecucion } y necesita GH_TOKEN (o GITHUB_TOKEN) con lectura de Actions.
import { pathToFileURL } from "node:url";

export const WORKFLOW_WORKER = ".github/workflows/diverger-worker.yml";
export const WORKFLOW_BUCLE = ".github/workflows/diverger-bucle.yml";
export const WORKFLOW_PLAN = ".github/workflows/diverger-plan.yml";
/** La cuenta del GITHUB_TOKEN de un job: con ella lanza diverger-plan.yml el bucle al integrarse la PR del plan. */
export const ACTIONS = "github-actions[bot]";

/** Las cuentas de las GitHub Apps acaban en [bot]: nunca son la persona responsable. */
export function esBot(login) {
  return /\[bot\]$/.test(login ?? "");
}

/** El nombre de Co-authored-by, sin saltos de línea ni los caracteres que delimitan el correo. */
export function nombreSeguro(nombre, login) {
  const limpio = String(nombre ?? "").replace(/[<>\p{Cc}]/gu, " ").replace(/\s+/g, " ").trim();
  return limpio || login;
}

/** Correo noreply de GitHub de una persona: nunca su correo real (ADR 0010 del harness). */
export function correoNoreply(login, id) {
  return `${id}+${login}@users.noreply.github.com`;
}

function ruta(path) {
  return String(path ?? "").split("@")[0];
}

/**
 * Persona que lanzó la ejecución del job del worker `ejecucion`, en `repo`. `api(ruta)` devuelve el JSON
 * de la API REST de GitHub. Con `pr` ({ tarea, base }), comprueba además con los datos de GitHub, no con
 * lo que diga la PR, que ese job es el worker de la tarea de la PR y corrió en su rama base. Con un
 * «Re-run» cuenta quien lanzó la ejecución la primera vez (actor), no quien la relanzó. Lanza un Error
 * con el motivo si no se puede saber.
 */
export async function quienLanzo({ api, repo, ejecucion, iniciativa, pr }) {
  if (!/^\d+$/.test(String(ejecucion))) throw new Error(`El id de la ejecución «${ejecucion}» no es válido`);
  const worker = await api(`repos/${repo}/actions/runs/${ejecucion}`);
  if (ruta(worker.path) !== WORKFLOW_WORKER) {
    throw new Error(`La ejecución ${ejecucion} no es del worker (${WORKFLOW_WORKER})`);
  }
  if (pr) {
    // El nombre del job del worker es «diverger-worker <tarea> <ejecución del bucle>» (su run-name).
    const tarea = /^diverger-worker (\S+) \S+$/.exec(worker.display_title ?? "")?.[1];
    if (tarea !== pr.tarea) {
      throw new Error(`La ejecución ${ejecucion} es del worker de la tarea ${tarea ?? "(desconocida)"}, `
        + `no de la tarea ${pr.tarea} de la rama de la PR`);
    }
    if (worker.head_branch !== pr.base) {
      throw new Error(`La ejecución ${ejecucion} corrió en la rama ${worker.head_branch ?? "(desconocida)"}, `
        + `no en la rama base de la PR (${pr.base})`);
    }
  }
  const lanzada = worker;
  if (esBot(worker.actor?.login)) {
    // El bucle lanza los workers con el GITHUB_TOKEN del job, github-actions[bot] (harness#753); antes, con la
    // identidad del harness. Las dos acaban en [bot]. Solo hay un bucle por iniciativa a la
    // vez (su concurrency), así que el que lanzó este worker es el que estaba en marcha cuando empezó.
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(iniciativa ?? "")) {
      throw new Error(`La iniciativa «${iniciativa ?? ""}» no es válida`);
    }
    const inicio = Date.parse(worker.created_at);
    const { workflow_runs: bucles = [] } = await api(
      `repos/${repo}/actions/workflows/diverger-bucle.yml/runs?per_page=100&created=${encodeURIComponent(`<=${worker.created_at}`)}`);
    const candidatos = bucles.filter((b) => ruta(b.path) === WORKFLOW_BUCLE
      && b.display_title === `diverger-bucle ${iniciativa}`
      && Date.parse(b.run_started_at ?? b.created_at) <= inicio
      && (b.status !== "completed" || Date.parse(b.updated_at) >= inicio));
    if (candidatos.length !== 1) {
      throw new Error(candidatos.length
        ? `Hay ${candidatos.length} bucles de ${iniciativa} en marcha cuando empezó el worker ${ejecucion}`
        : `No se encuentra el bucle de ${iniciativa} que lanzó el worker ${ejecucion}`);
    }
    return personaDelBucle({ api, repo, iniciativa, bucle: candidatos[0] });
  }
  return personaDeLaEjecucion(api, lanzada);
}

async function personaDeLaEjecucion(api, lanzada) {
  const login = lanzada.actor?.login ?? "";
  if (!login || esBot(login)) {
    throw new Error(`La ejecución ${lanzada.id} la lanzó ${login || "nadie"}, que no es una persona`);
  }
  return { ...await persona(api, login), ejecucion: lanzada.html_url };
}

/** La persona que lanzó el bucle `bucle` (la ejecución de diverger-bucle.yml): su actor o, si lo lanzó
 * diverger-plan.yml con el GITHUB_TOKEN al integrarse la PR del plan (harness#711), quien subió la rama del plan. */
async function personaDelBucle({ api, repo, iniciativa, bucle }) {
  let lanzada = bucle;
  if (lanzada.actor?.login === ACTIONS) {
    lanzada = await quienSubioElPlan({ api, repo, iniciativa, bucle: lanzada });
  }
  return personaDeLaEjecucion(api, lanzada);
}

/**
 * Persona que lanzó la ejecución `ejecucion` de diverger-bucle.yml de `iniciativa`: la de las PR de las tareas de
 * corrección que abre su validación de las pantallas (harness HU-CAL-08, ADR 0093). Comprueba con los datos de GitHub
 * que la ejecución es del bucle y de esa iniciativa. Lanza un Error con el motivo si no se puede saber.
 */
export async function quienLanzoElBucle({ api, repo, ejecucion, iniciativa }) {
  if (!/^\d+$/.test(String(ejecucion))) throw new Error(`El id de la ejecución «${ejecucion}» no es válido`);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(iniciativa ?? "")) throw new Error(`La iniciativa «${iniciativa ?? ""}» no es válida`);
  const bucle = await api(`repos/${repo}/actions/runs/${ejecucion}`);
  if (ruta(bucle.path) !== WORKFLOW_BUCLE) throw new Error(`La ejecución ${ejecucion} no es del bucle (${WORKFLOW_BUCLE})`);
  if (bucle.display_title !== `diverger-bucle ${iniciativa}`) {
    throw new Error(`La ejecución ${ejecucion} es «${bucle.display_title ?? ""}», no el bucle de ${iniciativa}`);
  }
  return personaDelBucle({ api, repo, iniciativa, bucle });
}

/**
 * La ejecución de diverger-plan.yml que abrió la PR del plan de `iniciativa` (plan/<iniciativa>, o con el sufijo
 * numérico que da el núcleo cuando esa rama ya existía), la última anterior al bucle. Su actor es quien subió la rama.
 * Desde harness#1153 la lanza launch_unattended en la rama base (workflow_dispatch), y la rama del plan es su entrada,
 * que da su título «diverger-plan <rama>»; antes corría con el push de la rama (head_branch), y se siguen aceptando.
 * Lanza un Error si no hay ninguna: un bucle lanzado con el GITHUB_TOKEN sin un plan subido antes no es de nadie.
 */
async function quienSubioElPlan({ api, repo, iniciativa, bucle }) {
  const inicio = Date.parse(bucle.run_started_at ?? bucle.created_at);
  // Sin construir una expresión regular con la iniciativa, que llega de fuera: la rama es plan/<iniciativa> o esa
  // misma con un sufijo numérico.
  const base = `plan/${iniciativa}`;
  const esDelPlan = (rama) => rama === base || (rama.startsWith(`${base}-`) && /^[0-9]+$/.test(rama.slice(base.length + 1)));
  const { workflow_runs: planes = [] } = await api(
    `repos/${repo}/actions/workflows/diverger-plan.yml/runs?per_page=100&created=${encodeURIComponent(`<=${bucle.created_at}`)}`);
  const ramaDe = (p) => p.event === "push" ? p.head_branch ?? ""
    : p.event === "workflow_dispatch" && (p.display_title ?? "").startsWith("diverger-plan ")
      ? p.display_title.slice("diverger-plan ".length) : "";
  const subidas = planes.filter((p) => ruta(p.path) === WORKFLOW_PLAN && esDelPlan(ramaDe(p))
    && Date.parse(p.created_at) <= inicio)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (!subidas.length) {
    throw new Error(`El bucle ${bucle.id} de ${iniciativa} se lanzó al integrarse un plan, `
      + `y no se encuentra quién subió la rama plan/${iniciativa}`);
  }
  return { ...subidas[0], html_url: bucle.html_url };
}

/**
 * Login, id y nombre de una persona según la API de usuarios de GitHub. Lanza un Error si GitHub no la
 * conoce o si es una cuenta de GitHub App, que nunca es la persona responsable.
 */
export async function persona(api, login) {
  if (esBot(login)) throw new Error(`${login} es una GitHub App, no una persona`);
  const usuario = await api(`users/${encodeURIComponent(login)}`);
  if (usuario.type === "Bot") throw new Error(`${login} es una GitHub App, no una persona`);
  return { login, id: usuario.id, nombre: nombreSeguro(usuario.name, login) };
}

/** Intentos de cada lectura y espera antes del segundo, que se dobla en cada uno: 1 s y 2 s (harness#794). */
export const INTENTOS = 3;
export const ESPERA_MS = 1000;
/** Tiempo máximo de cada intento: sin él, una API que acepta la conexión y no responde colgaría el job. */
export const LIMITE_MS = 15000;

/**
 * Cliente mínimo de la API REST de GitHub con el token del job. Solo lee (GET), así que repetir es seguro: un 5xx o
 * un fallo de la red se reintenta hasta INTENTOS veces, porque la API los da de vez en cuando justo al abrirse una PR
 * (harness#794). También un cuerpo que no se puede leer o un intento que pasa de LIMITE_MS. Un 4xx no se reintenta:
 * repetir no lo arregla.
 */
export function apiDeGitHub(token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? "",
  base = process.env.GITHUB_API_URL ?? "https://api.github.com",
  { intentos = INTENTOS, espera = ESPERA_MS, limite = LIMITE_MS,
    dormir = (ms) => new Promise((listo) => setTimeout(listo, ms)) } = {}) {
  return async (path) => {
    for (let intento = 1; ; intento += 1) {
      let respuesta;
      let datos;
      try {
        respuesta = await fetch(`${base}/${path}`, {
          headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
            ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          signal: AbortSignal.timeout(limite),
        });
        // El cuerpo se lee aquí: una conexión cortada a mitad o un cuerpo que no es JSON es un fallo pasajero más.
        if (respuesta.ok) datos = await respuesta.json();
      } catch (error) {
        if (intento >= intentos) {
          throw new Error(`La API de GitHub no responde a ${path}: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error });
        }
        await dormir(espera * 2 ** (intento - 1));
        continue;
      }
      if (respuesta.ok) return datos;
      if (respuesta.status < 500 || intento >= intentos) {
        throw new Error(`La API de GitHub responde ${respuesta.status} a ${path}`);
      }
      await dormir(espera * 2 ** (intento - 1));
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // Con --bucle, la ejecución es la del bucle y no la del worker (la validación de las pantallas, harness HU-CAL-08).
  const bucle = process.argv[2] === "--bucle";
  const [ejecucion, iniciativa] = process.argv.slice(bucle ? 3 : 2);
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  if (!ejecucion || !repo) {
    console.error("Uso: GITHUB_REPOSITORY=<dueño>/<repo> node scripts/lanzador.mjs [--bucle] <id del job del worker o del bucle> <iniciativa>");
    process.exit(2);
  }
  try {
    const quien = bucle ? quienLanzoElBucle : quienLanzo;
    console.log(JSON.stringify(await quien({ api: apiDeGitHub(), repo, ejecucion, iniciativa })));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
