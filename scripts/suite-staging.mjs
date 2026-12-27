// Pasa la suite de aceptación generada contra la aplicación desplegada en staging (harness#1098).
// Uso: node scripts/suite-staging.mjs <fichero del resultado> [<carpeta de la aplicación>], con URL, DIVERGER_ID_TOKEN_IT y DIVERGER_ID_TOKEN_EMPLEADO.
//
// Son los mismos pasos y el mismo ejecutor que en el CI (test/reglas/pasos.ts), con peticiones de verdad: comprueba lo que
// la aplicación en memoria no puede, como la base de datos, los permisos y la configuración del despliegue. Sin modelo.
//
// De la carpeta de la aplicación solo lee datos: la suite y qué historias están hechas. En el flujo es el commit que sirve
// staging. El del propio flujo es el que arrancó el bucle, con todas las tareas pendientes.
//
// En staging solo hay dos cuentas. La persona con staging: true es la de IT, y otra, la del empleado, que no tiene
// permisos. Un criterio que necesita más personas, otra fecha u otra configuración no se ejecuta aquí, y se dice.
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ejecutar, historiasHechas, leerSuite } from "../test/reglas/pasos.ts";

/** Quiénes hacen peticiones en un criterio. */
const quienes = (criterio) => new Set((criterio.steps ?? []).flatMap((p) => p.together ?? [p]).map((p) => p.as).filter(Boolean));

/** Por qué un criterio no se puede ejecutar en staging, o null si se puede. */
export function motivoDeOmitir(pasos, criterio, hechas) {
  if (criterio.notExecutable) return `no se comprueba con la API: ${criterio.notExecutable}`;
  const faltan = [pasos.story, ...(criterio.needs ?? [])].filter((h) => !hechas.has(h));
  if (faltan.length) return `espera a ${faltan.join(", ")}`;
  if (criterio.steps.some((p) => p.today !== undefined)) return "fija la fecha de hoy, y staging tiene la suya";
  const otras = [...quienes(criterio)].filter((clave) => !pasos.users[clave].staging);
  if (otras.length > 1) return `necesita ${otras.length} personas sin permisos, y staging tiene una`;
  const correos = Object.values(pasos.users).map((u) => u.email.toLowerCase());
  for (const [nombre, valor] of Object.entries(pasos.env ?? {})) {
    const partes = valor.toLowerCase().split(/[\s,;]+/).filter(Boolean);
    if (!partes.length || !partes.every((p) => correos.includes(p))) return `necesita ${nombre} con un valor que staging puede no tener`;
    if (otras.some((clave) => partes.includes(pasos.users[clave].email.toLowerCase()))) {
      return `necesita dos cuentas en ${nombre}, y staging tiene una`;
    }
  }
  return null;
}

/** El correo de la cuenta de un token de identidad de Google. */
function correoDe(token) {
  const { email } = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
  if (typeof email !== "string") throw new Error("El token de una cuenta de validación no tiene correo");
  return email;
}

/** Ejecuta la suite contra una URL: [{ historia, criterio, resultado: pasa|falla|omitido, detalle }]. */
export async function pasarSuite(raiz, url, tokens, traer = fetch) {
  const cuentas = { it: { token: tokens.it, email: correoDe(tokens.it) }, empleado: { token: tokens.empleado, email: correoDe(tokens.empleado) } };
  const hechas = historiasHechas(raiz);
  const filas = [];
  for (const pasos of leerSuite(raiz)) {
    for (const criterio of pasos.criteria) {
      const fila = { historia: pasos.story, criterio: criterio.criterion };
      const motivo = motivoDeOmitir(pasos, criterio, hechas);
      if (motivo) {
        filas.push({ ...fila, resultado: "omitido", detalle: motivo });
        continue;
      }
      // Quien hace peticiones es la cuenta de staging, con su correo; quien solo se nombra conserva el suyo.
      const piden = quienes(criterio);
      const cuentaDe = new Map();
      const users = Object.fromEntries(Object.entries(pasos.users).map(([clave, u]) => {
        if (!piden.has(clave) && !u.staging) return [clave, u];
        const cuenta = u.staging ? cuentas.it : cuentas.empleado;
        cuentaDe.set(cuenta.email, cuenta);
        return [clave, { ...u, email: cuenta.email }];
      }));
      const acceso = {
        async pedir(metodo, ruta, usuario, cuerpo) {
          const r = await traer(`${url.replace(/\/$/, "")}${ruta}`, {
            method: metodo, redirect: "error", signal: AbortSignal.timeout(30_000),
            headers: { ...(usuario && { authorization: `Bearer ${cuentaDe.get(usuario.email).token}` }), ...(cuerpo !== undefined && { "content-type": "application/json" }) },
            ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
          });
          const texto = await r.text();
          let body = texto;
          try { body = JSON.parse(texto); } catch { /* No es JSON: se compara como texto. */ }
          return { status: r.status, body };
        },
      };
      let fallo;
      try {
        fallo = await ejecutar({ ...pasos, users }, criterio, acceso, hechas);
      } catch (error) {
        fallo = `No se pudo ejecutar: ${error.message}`;
      }
      filas.push({ ...fila, resultado: fallo ? "falla" : "pasa", detalle: fallo ?? "" });
    }
  }
  return filas;
}

const cuantos = (filas, resultado) => filas.filter((f) => f.resultado === resultado).length;
const celda = (texto) => texto.replace(/[|\r\n`<>]/g, " ").slice(0, 300);

/** El resumen para la página de la ejecución. */
export function resumir(filas) {
  if (!filas.length) return "## Suite de aceptación en staging\n\nLa aplicación no tiene pasos en `tests/aceptacion/`: se planificó antes de que existieran.\n";
  const tabla = filas.filter((f) => f.resultado !== "pasa").map((f) => `| ${f.historia} | ${f.criterio} | ${f.resultado} | ${celda(f.detalle)} |`);
  return [`## Suite de aceptación en staging`, "",
    `Pasan ${cuantos(filas, "pasa")}, fallan ${cuantos(filas, "falla")} y no se ejecutan ${cuantos(filas, "omitido")}. Informa y no decide: el CI ya ha exigido todos los criterios que se pueden comprobar antes de integrar.`,
    ...(tabla.length ? ["", "| Historia | Criterio | Resultado | Detalle |", "|---|---|---|---|", ...tabla] : []), ""].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { URL: url, DIVERGER_ID_TOKEN_IT: it, DIVERGER_ID_TOKEN_EMPLEADO: empleado, SHA: sha = "" } = process.env;
  const destino = process.argv[2];
  if (!url || !it || !empleado || !destino) {
    console.error("::error::Faltan URL, DIVERGER_ID_TOKEN_IT, DIVERGER_ID_TOKEN_EMPLEADO o el fichero del resultado");
    process.exit(2);
  }
  const raiz = process.argv[3] ? resolve(process.argv[3]) : join(import.meta.dirname, "..");
  const filas = await pasarSuite(raiz, url, { it, empleado });
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, `${JSON.stringify({ schemaVersion: 1, sha, criterios: filas }, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumir(filas));
  console.log(resumir(filas));
  if (filas.length && cuantos(filas, "omitido") === filas.length) {
    console.log("::warning::La suite de aceptación no ha ejecutado ningún criterio en staging: mira en el resumen a qué esperan");
  }
  if (cuantos(filas, "falla")) console.log(`::warning::Fallan ${cuantos(filas, "falla")} criterios de la suite de aceptación en staging`);
}
