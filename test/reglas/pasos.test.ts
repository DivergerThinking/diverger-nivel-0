// La suite de aceptación generada (harness#1098): cada criterio con sus pasos se ejecuta contra la aplicación entera, en
// memoria, sin red y sin modelo. Un criterio es obligatorio cuando están hechas su historia y las que necesita; hasta
// entonces sale como omitido. Así, una PR que rompe el criterio de otra historia falla aquí, antes de integrarse.
//
// En la plantilla y en una aplicación anterior a los pasos no hay ninguno, y solo corren los tests del ejecutor.
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Persona } from "../../lib/auth.js";
import { tareaEnCurso } from "../../scripts/exportaciones.mjs";
import { ejecutar, historiasHechas, leerSuite, type Acceso, type Criterio, type Esperada, type Pasos, type Respuesta } from "./pasos.js";

const RAIZ = join(import.meta.dirname, "..", "..");

/** La aplicación recién arrancada, sin datos: con las variables de entorno de la historia y su reloj. */
async function enMemoria(pasos: Pasos): Promise<Acceso> {
  for (const [nombre, valor] of Object.entries(pasos.env ?? {})) vi.stubEnv(nombre, valor);
  // Un módulo puede leer su configuración al cargarse, así que se carga después de ponerla.
  vi.resetModules();
  const { crearServidor } = await import("../../app/server.js");
  const personas = new Map<string, Persona>();
  // Solo se cambia la fecha: los temporizadores siguen siendo los de verdad. Avanza un segundo por petición, así que nada
  // se crea en el mismo instante que otra cosa y ordenar por la fecha da siempre lo mismo.
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
  const app = await crearServidor({ googleClientId: "aceptacion", verificarToken: (token) => Promise.resolve(personas.get(token) ?? null) });
  return {
    async pedir(metodo, ruta, usuario, cuerpo): Promise<Respuesta> {
      if (usuario) personas.set(usuario.email, { email: usuario.email, nombre: usuario.name ?? usuario.email });
      vi.setSystemTime(Date.now() + 1000);
      const r = await app.inject({
        method: metodo as "GET", url: ruta,
        headers: { ...(usuario && { authorization: `Bearer ${usuario.email}` }), ...(cuerpo !== undefined && { "content-type": "application/json" }) },
        ...(cuerpo !== undefined && { payload: JSON.stringify(cuerpo) }),
      });
      let body: unknown = r.body;
      try { body = r.json(); } catch { /* No es JSON: se compara como texto. */ }
      return { status: r.statusCode, body };
    },
    fijarHoy(dia) {
      // A las 15:00 UTC es el mismo día en Europa y en América.
      vi.setSystemTime(new Date(`${dia}T15:00:00Z`));
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// La tarea que se está construyendo cuenta como hecha: su worker pasa estas comprobaciones antes de marcarla, y tiene que
// ver aquí lo que su código no cumple.
const hechas = historiasHechas(RAIZ, tareaEnCurso(process.env, RAIZ));
for (const pasos of leerSuite(RAIZ)) {
  describe(`aceptación de ${pasos.story}`, () => {
    for (const criterio of pasos.criteria) {
      const nombre = `${pasos.story} criterio ${criterio.criterion}`;
      const faltan = [pasos.story, ...(criterio.needs ?? [])].filter((historia) => !hechas.has(historia));
      if (criterio.notExecutable) it.skip(`${nombre}: no se comprueba con la API: ${criterio.notExecutable}`);
      else if (faltan.length) it.skip(`${nombre}: espera a ${faltan.join(", ")}`);
      else it(nombre, async () => { expect(await ejecutar(pasos, criterio, await enMemoria(pasos), hechas)).toBeNull(); });
    }
  });
}

describe("el ejecutor de la suite de aceptación", () => {
  const PASOS: Pasos = { schemaVersion: 1, story: "HU-APP-01", users: { ana: { email: "ana@empresa.com" } }, criteria: [] };
  const HECHAS = new Set(["HU-APP-01"]);
  const criterio = (...steps: NonNullable<Criterio["steps"]>): Criterio => ({ criterion: 1, steps });
  /** Una API de juguete: guarda lo que se le envía y rechaza un nombre repetido. */
  function juguete() {
    const cosas: { id: string; nombre: string }[] = [];
    const peticiones: string[] = [];
    const acceso: Acceso = {
      pedir(metodo, ruta, usuario, cuerpo) {
        peticiones.push(`${metodo} ${ruta} ${usuario?.email ?? "sin sesión"}`);
        if (!usuario) return Promise.resolve({ status: 401, body: { error: "Inicia sesión" } });
        if (metodo === "GET") return Promise.resolve({ status: 200, body: cosas });
        const { nombre } = cuerpo as { nombre: string };
        if (cosas.some((c) => c.nombre === nombre)) return Promise.resolve({ status: 409, body: { error: "Repetido" } });
        cosas.push({ id: `id ${cosas.length + 1}`, nombre });
        return Promise.resolve({ status: 201, body: cosas.at(-1) });
      },
    };
    return { acceso, peticiones };
  }
  const alta = { as: "ana", request: "POST /api/cosas", body: { nombre: "Mesa {{aleatorio}}" }, status: 201 };

  it("cumple un criterio, guarda valores y los codifica en la ruta", async () => {
    const { acceso, peticiones } = juguete();
    expect(await ejecutar(PASOS, criterio(
      { ...alta, save: { cosa: "id" }, check: [{ field: "nombre", equals: "Mesa {{aleatorio}}" }, { present: "id" }, { absent: "persona" }] },
      { as: "ana", request: "GET /api/cosas/{{cosa}}", status: 200, check: [{ contains: { id: "{{cosa}}" } }, { notContains: { id: "otra" } }] },
      { as: null, request: "GET /api/cosas", status: 401 },
    ), acceso, HECHAS)).toBeNull();
    expect(peticiones).toEqual(["POST /api/cosas ana@empresa.com", "GET /api/cosas/id%201 ana@empresa.com", "GET /api/cosas sin sesión"]);
  });

  it("dice el paso que falla, el código y lo que respondió", async () => {
    expect(await ejecutar(PASOS, criterio(alta, alta), juguete().acceso, HECHAS))
      .toBe('Paso 2, POST /api/cosas: respondió 409 y se esperaba 201: {"error":"Repetido"}');
  });

  it.each([
    [{ field: "0.nombre", equals: "Silla" }, "«0.nombre» vale"],
    [{ contains: { nombre: "Silla" } }, "no tiene ningún elemento"],
    [{ notContains: { nombre: "Mesa {{aleatorio}}" } }, "tiene un elemento"],
    [{ absent: "0.id" }, "no tenía que estar"],
    [{ present: "0.persona" }, "falta «0.persona»"],
    [{ inOrder: [{ id: "id 2" }, { id: "id 1" }] }, "en su orden"],
    [{ field: "0.id", contains: { id: "x" } }, "no es una lista"],
  ])("una comprobación que no se cumple falla: %j", async (check, motivo) => {
    expect(await ejecutar(PASOS, criterio(alta, { ...alta, body: { nombre: "Banco" } },
      { as: "ana", request: "GET /api/cosas", status: 200, check: [check] }), juguete().acceso, HECHAS)).toContain(motivo);
  });

  it("con varias peticiones a la vez empareja las respuestas por su código, en cualquier orden", async () => {
    const dos = (...answers: Esperada[]) => ejecutar(PASOS, criterio({ together: [alta, alta], answers },
      { as: "ana", request: "GET /api/cosas", status: 200, check: [{ field: "0.id", equals: "{{creada}}" }] }), juguete().acceso, HECHAS);
    const creada = { status: 201, save: { creada: "id" } };
    expect(await dos({ status: 409, check: [{ field: "error", equals: "Repetido" }] }, creada)).toBeNull();
    expect(await dos({ status: 409, check: [{ field: "error", equals: "Otro" }] }, creada)).toContain("Paso 1, a la vez: «error» vale");
    expect(await dos({ status: 201 }, creada)).toBe("Paso 1, a la vez: respondió 201, 409 y se esperaba 201, 201");
  });

  it("un paso que espera a otra historia se salta hasta que está hecha", async () => {
    const pasos = criterio(alta, { needs: ["HU-APP-02"], as: "ana", request: "GET /api/cosas", status: 500 });
    expect(await ejecutar(PASOS, pasos, juguete().acceso, HECHAS)).toBeNull();
    expect(await ejecutar(PASOS, pasos, juguete().acceso, new Set(["HU-APP-01", "HU-APP-02"]))).toContain("Paso 2");
  });

  it("un valor que no se ha guardado es un error, no un texto cualquiera", async () => {
    await expect(ejecutar(PASOS, criterio({ ...alta, body: { nombre: "{{nadie}}" } }), juguete().acceso, HECHAS)).rejects.toThrow("«nadie»");
  });

  it("levanta la aplicación en memoria, con sesión y con el día fijado", async () => {
    const acceso = await enMemoria({ ...PASOS, env: { DE_PRUEBA: "sí" } });
    expect(process.env.DE_PRUEBA).toBe("sí");
    expect((await acceso.pedir("GET", "/api/salud", null, undefined)).status).toBe(200);
    expect((await acceso.pedir("GET", "/api/no-existe", null, undefined)).status).toBe(401);
    expect((await acceso.pedir("GET", "/api/no-existe", { email: "ana@empresa.com" }, undefined)).status).toBe(404);
    acceso.fijarHoy?.("2026-12-19");
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-19");
  });
});
