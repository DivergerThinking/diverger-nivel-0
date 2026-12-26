// Las referencias internas del harness (una historia, una decisión o una issue) van entre paréntesis o encabezando la
// frase. Así, al generar la plantilla con la marca de un cliente se quitan sin romper el texto; una suelta en mitad de
// una frase no se puede quitar, y la plantilla no se publica (DivergerThinking/Diverger-ExP-Harness#1453).
// Es la misma regla que scripts/referencias.py del harness, que es privado: el CI de una PR no lo puede descargar. Si
// cambia allí, se cambia aquí. El generador vuelve a comprobarlo antes de publicar.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { esLaPlantilla } from "./repositorio.js";

const RAIZ = join(import.meta.dirname, "..", "..");

const AREAS = "NUC|EJE|CAL|GP|TEL|SEC|FM|ARQ|OPS|DEP|DOC";
const HISTORIA = String.raw`(?:HU|EN)-(?:${AREAS})-\d+`;
const ISSUE = String.raw`(?<![&\w/])(?:[\w-]*harness|[\w-]*golden-path|[\w-]+-nivel-\d)?#\d{2,4}\b(?![\w-])`;
const ADR = String.raw`\bADR (?!0001)\d{4}\b`;
const REQUISITO = String.raw`\bRQ\.(?!00)\d{3}\b(?!-)`;
const DECISION = String.raw`\bDEC-(?!0[1-3])\d{2}\b`;
const FUERTE = `(?:${HISTORIA}|${ISSUE}|${ADR}|${REQUISITO}|${DECISION})`;
const HALLAZGO = String.raw`[WITRM]\d{1,2}`;
const DEL = "(?: (?:del harness|of the harness|de Diverger|de la auditoría(?: de la fase 1)?))?";
const ANTES = "(?:(?:(?:segunda )?revisi(?:ón|ones)(?: de seguridad)?|notas|decisión|criterio|principio|prueba real|"
  + String.raw`decision|criterion|review|issue|PR|[Vv]éase|[Vv]er|see|desde|since)(?: \d+)? )?`
  + "(?:(?:de|del|of|en|in) )?(?:(?:la|el|las|the) )?(?:PR (?:de |of )?)?(?:(?:la|el|the) )?";
const TRAMO = new RegExp(`^${ANTES}(?:${FUERTE}|${HALLAZGO})(?: ${HALLAZGO})?`
  + `(?: (?:de|del|en|of|in)(?: la| el| the)? (?:${FUERTE}|${HALLAZGO}))?${DEL}$`);
const SALTO = String.raw`[ \t]*\r?\n[ \t]*(?:(?:#(?!\d)|//|\*)[ \t]*)?`;
const PARENTESIS = /([ \t]?)\(([^()\r\n]*(?:\r?\n[^()\r\n]*){0,2})\)([.,;:]?[ \t]?)/g;
const SEPARADOR = new RegExp(String.raw`((?:\s*[,;]${SALTO}|\s*[,;]\s*|\s+(?:y|e|and)\s+))`);
const LISTA = `${FUERTE}(?: ${HALLAZGO})?${DEL}(?:(?:, | y | and )${FUERTE}(?: ${HALLAZGO})?)*`;
const CABEZA = new RegExp(String.raw`((?:^|(?<=["'(«])|(?<=# )|(?<=// )|(?<=\. ))[ \t]*)${LISTA}: (?=\S)`, "gm");
const ENLACE = /\[([^\]\n]*)\]\(https:\/\/github\.com\/DivergerThinking\/Diverger-ExP-Harness\/[^)\s]*\)/g;
// Un ejemplo no es una referencia: lo que va entre «», entre comillas inversas o en una traza con flechas.
const EJEMPLO = new RegExp(String.raw`«[^«»\n]*(?:\n[^«»\n]*)?»|` + "`[^`\\n]+`"
  + String.raw`|\\"[^\\"\n]+|such as [^\s\]]+|${REQUISITO} → [^\n]*|${HISTORIA} (?:→|\(sin empezar\))[^\n]*`, "g");

function sinParentesis(texto: string): string {
  return texto.replace(PARENTESIS, (todo: string, antes: string, dentro: string, tras: string) => {
    const trozos = dentro.split(SEPARADOR);
    const tramos = trozos.filter((_, i) => i % 2 === 0)
      .map((tramo, i) => ({ tramo, separador: trozos[2 * i - 1] ?? "", limpio: tramo.replace(new RegExp(SALTO, "g"), " ").trim() }));
    const deReferencia = tramos.filter(({ limpio }) => TRAMO.test(limpio));
    if (!deReferencia.some(({ tramo }) => new RegExp(FUERTE).test(tramo))) return todo;
    const siguen = tramos.filter(({ limpio }) => !TRAMO.test(limpio));
    if (!siguen.length) {
      const salto = new RegExp(SALTO).exec(dentro);
      return salto ? tras.trimEnd() + salto[0] : tras;
    }
    return `${antes}(${siguen.map(({ tramo, separador }, i) => (i ? separador + tramo : tramo.trimStart())).join("")})${tras}`;
  });
}

// Las que siguen en el texto después de quitar las que se pueden, como «línea referencia».
function sueltas(texto: string, markdown = false): string[] {
  let limpio = sinParentesis(texto.replace(ENLACE, "$1")).replace(CABEZA, "$1");
  // En Markdown, una historia que no iba entre paréntesis ni en cabeza es siempre un ejemplo.
  if (markdown) limpio = limpio.replace(new RegExp(String.raw`\b(HU|EN)-(?:${AREAS})-(?=\d)`, "g"), "$1-APP-");
  limpio = limpio.replace(EJEMPLO, (ejemplo) => "\n".repeat(ejemplo.split("\n").length - 1));
  return limpio.split(/\r?\n/).flatMap((linea, i) => (linea.match(new RegExp(FUERTE, "g")) ?? [])
    // Un requisito suelto no se distingue de uno del catálogo de la aplicación.
    .filter((referencia) => !referencia.startsWith("RQ."))
    .map((referencia) => `${i + 1} ${referencia}`));
}

// Los ficheros versionados; null fuera de un repositorio de git, como en la carpeta limpia del job repo-nuevo.
function versionados(): string[] | null {
  try {
    return execFileSync("git", ["ls-files", "-z"], { cwd: RAIZ, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\0").filter(Boolean);
  } catch {
    return null;
  }
}

describe("referencias internas del harness", () => {
  // Con los trozos separados, para que este fichero no tenga las referencias sueltas que busca.
  const adr = ["ADR", "0063"].join(" ");
  const issue = ["harness", "717"].join("#");
  const historia = ["HU", "CAL", "08"].join("-");

  it("una entre paréntesis o encabezando la frase se puede quitar", () => {
    expect(sueltas(`// Un reintento por tarea (${historia} del harness, ${adr}).`)).toEqual([]);
    expect(sueltas(`// Un reintento por tarea (${historia},\n// ${adr}): lo cuenta el bucle.`)).toEqual([]);
    expect(sueltas(`// ${issue}: un reintento por tarea.`)).toEqual([]);
  });

  it("una suelta en la frase, o en un paréntesis con más texto en su tramo, sale con su línea", () => {
    expect(sueltas(`// Primera línea.\n// Lo describe el ${adr}, desde ${issue}.`)).toEqual([`2 ${adr}`, `2 ${issue}`]);
    expect(sueltas(`// Un worker (contrato del ${adr} del harness).`)).toEqual([`1 ${adr}`]);
  });

  it("los ejemplos de una aplicación no cuentan", () => {
    expect(sueltas("// La tarea HU-EQU-01, del ADR 0001, y la PR #5. Un ejemplo: «#42».")).toEqual([]);
  });

  // En un nivel o en una aplicación generada se salta: sus ficheros citan sus propias issues y decisiones.
  const ficheros = versionados();
  it.runIf(esLaPlantilla && ficheros)("en la propia plantilla, no queda ninguna suelta", () => {
    const quedan = (ficheros ?? []).flatMap((ruta) => {
      const datos = readFileSync(join(RAIZ, ruta));
      if (datos.includes(0)) return [];
      return sueltas(datos.toString("utf8"), ruta.endsWith(".md")).map((suelta) => `${ruta}:${suelta}`);
    });
    expect(quedan, "Reescribe la frase para que la referencia vaya entre paréntesis").toEqual([]);
  });
});
