// Ejecuta la suite de aceptación generada (tests/aceptacion/, harness#1098). Cada historia tiene su <historia>.feature,
// que leen las personas, y sus pasos, <historia>.pasos.json: por criterio, las peticiones a la API y lo que tienen que
// responder. Los dos los escribe el núcleo antes de que haya código, y ningún worker los cambia.
//
// El ejecutor no sabe cómo se hacen las peticiones: recibe un Acceso. En el CI es la aplicación en memoria y en staging,
// la desplegada. Así, un criterio significa lo mismo en los dos sitios.
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

export interface Usuario {
  email: string;
  name?: string;
  /** Tiene los permisos de la cuenta con la que se valida staging, que hace de ella allí. */
  staging?: boolean;
}

export interface Peticion {
  /** Quién la hace: una clave de users, o null sin iniciar sesión. */
  as: string | null;
  /** «POST /api/equipos/{{equipo}}/prestamo». */
  request: string;
  body?: unknown;
}

export interface Comprobacion {
  /** El campo, con puntos: «estado», «0.nombre». Sin él, la respuesta entera. */
  field?: string;
  equals?: unknown;
  /** La lista tiene un elemento con al menos estos campos. */
  contains?: Record<string, unknown>;
  notContains?: Record<string, unknown>;
  /** La lista tiene estos elementos en este orden, aunque haya otros en medio. */
  inOrder?: Record<string, unknown>[];
  /** El campo está en la respuesta, valga lo que valga. */
  present?: string;
  /** El campo no está en la respuesta. */
  absent?: string;
}

/** Lo que tiene que responder una petición. */
export interface Esperada {
  status?: number;
  check?: Comprobacion[];
  /** Guarda campos de la respuesta: { "equipo": "id" } deja {{equipo}}. */
  save?: Record<string, string>;
}

export interface Paso extends Partial<Peticion>, Esperada {
  /** Las historias que tienen que estar hechas para este paso; hasta entonces se salta, y el criterio se exige sin él. */
  needs?: string[];
  /** El día de hoy desde este paso, AAAA-MM-DD. */
  today?: string;
  /** En vez de una petición, varias a la vez. */
  together?: Peticion[];
  /** Lo que responden las peticiones a la vez, una por petición y en cualquier orden. */
  answers?: Esperada[];
}

export interface Criterio {
  criterion: number;
  /** Las historias que tienen que estar hechas además de la suya. */
  needs?: string[];
  steps?: Paso[];
  /** Por qué no se puede comprobar con la API. */
  notExecutable?: string;
}

export interface Pasos {
  schemaVersion: 1;
  story: string;
  env?: Record<string, string>;
  users: Record<string, Usuario>;
  criteria: Criterio[];
}

export interface Respuesta {
  status: number;
  body: unknown;
}

export interface Acceso {
  pedir(metodo: string, ruta: string, usuario: Usuario | null, cuerpo: unknown): Promise<Respuesta>;
  /** Fija el día de hoy; sin ella, un criterio que lo necesita no se ejecuta aquí. */
  fijarHoy?(dia: string): void;
}

const leer = (ruta: string): unknown => JSON.parse(readFileSync(ruta, "utf8"));
const ficheros = (carpeta: string, fin: string) => (existsSync(carpeta) ? readdirSync(carpeta).filter((f) => f.endsWith(fin)).sort() : []);

/** Los pasos de todas las historias. Vacía en la plantilla y en una aplicación anterior a los pasos. */
export function leerSuite(raiz: string): Pasos[] {
  const suite = join(raiz, "tests", "aceptacion");
  return ficheros(suite, ".pasos.json").map((fichero) => leer(join(suite, fichero)) as Pasos);
}

/** Las historias con todas sus tareas hechas, en cualquier iniciativa. La tarea en curso, si se da, cuenta como hecha. */
export function historiasHechas(raiz: string, enCurso?: string): Set<string> {
  const estado = join(raiz, ".diverger");
  const hecha = new Map<string, boolean>();
  for (const iniciativa of existsSync(estado) ? readdirSync(estado) : []) {
    const tareas = join(estado, iniciativa, "tasks");
    for (const fichero of ficheros(tareas, ".json")) {
      const { id, story, status } = leer(join(tareas, fichero)) as { id?: string; story?: string; status?: string };
      if (story) hecha.set(story, (hecha.get(story) ?? true) && (status === "done" || (id !== undefined && id === enCurso)));
    }
  }
  return new Set([...hecha].filter(([, h]) => h).map(([historia]) => historia));
}

const texto = (valor: unknown): string => (valor === undefined ? "nada" : JSON.stringify(valor));

/** El valor de un campo con puntos, o undefined si no está. */
function campo(datos: unknown, ruta: string): unknown {
  return ruta.split(".").reduce<unknown>((valor, parte) =>
    valor !== null && typeof valor === "object" ? (valor as Record<string, unknown>)[parte] : undefined, datos);
}

const tiene = (elemento: unknown, esperado: Record<string, unknown>) =>
  Object.entries(esperado).every(([clave, valor]) => isDeepStrictEqual(campo(elemento, clave), valor));

function comprobar(respuesta: unknown, c: Comprobacion): string | null {
  if (c.absent !== undefined) {
    const valor = campo(respuesta, c.absent);
    return valor === undefined ? null : `«${c.absent}» no tenía que estar y vale ${texto(valor)}`;
  }
  if (c.present !== undefined) return campo(respuesta, c.present) === undefined ? `falta «${c.present}»: ${texto(respuesta)}` : null;
  const datos = c.field === undefined ? respuesta : campo(respuesta, c.field);
  const donde = c.field === undefined ? "la respuesta" : `«${c.field}»`;
  if ("equals" in c) return isDeepStrictEqual(datos, c.equals) ? null : `${donde} vale ${texto(datos)} y se esperaba ${texto(c.equals)}`;
  if (!Array.isArray(datos)) return `${donde} no es una lista: ${texto(datos)}`;
  const { contains, notContains } = c;
  if (contains) return datos.some((e) => tiene(e, contains)) ? null : `${donde} no tiene ningún elemento con ${texto(contains)}: ${texto(datos)}`;
  if (notContains) return datos.some((e) => tiene(e, notContains)) ? `${donde} tiene un elemento con ${texto(notContains)}` : null;
  let desde = 0;
  for (const esperado of c.inOrder ?? []) {
    const posicion = datos.findIndex((e, i) => i >= desde && tiene(e, esperado));
    if (posicion < 0) return `${donde} no tiene ${texto(esperado)} en su orden: ${texto(datos)}`;
    desde = posicion + 1;
  }
  return null;
}

/** Ejecuta un criterio, sin los pasos que esperan a una historia que no está hecha. Devuelve null si se cumple o, si no, el primer paso que falla y por qué. */
export async function ejecutar(pasos: Pasos, criterio: Criterio, acceso: Acceso, hechas: Set<string>): Promise<string | null> {
  const variables: Record<string, unknown> = { aleatorio: randomBytes(4).toString("hex") };
  for (const [clave, usuario] of Object.entries(pasos.users)) variables[`email_${clave}`] = usuario.email;
  const enTexto = (plantilla: string, codificar = (v: string) => v) => plantilla.replace(/\{\{(\w+)\}\}/g, (_, nombre: string) => {
    if (!(nombre in variables)) throw new Error(`no hay ningún valor guardado como «${nombre}»`);
    const valor = variables[nombre];
    return codificar(typeof valor === "string" ? valor : texto(valor));
  });
  // Un texto que es solo {{nombre}} toma el valor con su tipo; dentro de otro texto, como texto.
  const poner = (valor: unknown): unknown => {
    if (typeof valor === "string") {
      const solo = /^\{\{(\w+)\}\}$/.exec(valor)?.[1];
      return solo !== undefined && solo in variables ? variables[solo] : enTexto(valor);
    }
    if (Array.isArray(valor)) return valor.map(poner);
    if (valor !== null && typeof valor === "object") {
      return Object.fromEntries(Object.entries(valor).map(([clave, v]) => [clave, poner(v)]));
    }
    return valor;
  };
  const pedir = ({ as, request, body }: Peticion) => {
    const [metodo = "", ruta = ""] = request.split(" ");
    return acceso.pedir(metodo, enTexto(ruta, encodeURIComponent), as === null ? null : pasos.users[as] ?? null, poner(body));
  };

  const revisar = (r: Respuesta, esperada: Esperada, donde: string): string | null => {
    if (r.status !== esperada.status) return `${donde}: respondió ${r.status} y se esperaba ${esperada.status ?? "nada"}: ${texto(r.body)}`;
    for (const comprobacion of esperada.check ?? []) {
      const fallo = comprobar(r.body, poner(comprobacion) as Comprobacion);
      if (fallo) return `${donde}: ${fallo}`;
    }
    for (const [variable, ruta] of Object.entries(esperada.save ?? {})) {
      const valor = campo(r.body, ruta);
      if (valor === undefined) return `${donde}: la respuesta no tiene «${ruta}»: ${texto(r.body)}`;
      variables[variable] = valor;
    }
    return null;
  };

  for (const [i, paso] of (criterio.steps ?? []).entries()) {
    if (paso.needs?.some((historia) => !hechas.has(historia))) continue;
    if (paso.today !== undefined) acceso.fijarHoy?.(paso.today);
    const numero = `Paso ${i + 1}`;
    if (paso.together) {
      const respuestas = await Promise.all(paso.together.map(pedir));
      const codigos = (lista: { status?: number }[]) => lista.map((r) => r.status ?? 0).sort().join(", ");
      const esperadas = paso.answers ?? [];
      if (codigos(respuestas) !== codigos(esperadas)) {
        return `${numero}, a la vez: respondió ${codigos(respuestas)} y se esperaba ${codigos(esperadas)}`;
      }
      const quedan = [...respuestas];
      for (const esperada of esperadas) {
        const [r] = quedan.splice(quedan.findIndex((q) => q.status === esperada.status), 1);
        const fallo = r && revisar(r, esperada, `${numero}, a la vez`);
        if (fallo) return fallo;
      }
      continue;
    }
    if (paso.request === undefined) continue;
    const r = await pedir({ as: paso.as ?? null, request: paso.request, body: paso.body });
    const fallo = revisar(r, paso, `${numero}, ${paso.request}`);
    if (fallo) return fallo;
  }
  return null;
}
