import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { almacenEnMemoria, type Almacen } from "../../lib/datos.js";
import { listarEquipos, rutas } from "./index.js";

async function conEquipos(almacen: Almacen): Promise<void> {
  await almacen.guardar("equipos_equipos", "e2", { id: "e2", nombre: "Proyector sala 2", prestado: false });
  await almacen.guardar("equipos_equipos", "e1", {
    id: "e1",
    nombre: "Portátil 07",
    prestado: true,
    persona: "Ana Pérez",
    devolucion: "2099-12-15",
  });
}

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
});

describe("listarEquipos", () => {
  it("da los equipos con la persona y la devolución de los prestados", async () => {
    const almacen = almacenEnMemoria();
    await conEquipos(almacen);
    expect(await listarEquipos(almacen)).toEqual([
      { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" },
      { id: "e2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

  it("sin equipos da una lista vacía", async () => {
    expect(await listarEquipos(almacenEnMemoria())).toEqual([]);
  });
});

describe("GET /api/equipos", () => {
  it("con un token válido responde 200 con la lista de equipos", async () => {
    const almacen = almacenEnMemoria();
    await conEquipos(almacen);
    app = Fastify();
    await app.register(rutas, { almacen });
    const respuesta = await app.inject("/api/equipos");
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual([
      { id: "e1", nombre: "Portátil 07", prestado: true, persona: "Ana Pérez", devolucion: "2099-12-15" },
      { id: "e2", nombre: "Proyector sala 2", prestado: false },
    ]);
  });

});
