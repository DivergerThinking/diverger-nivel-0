import { describe, expect, it } from "vitest";
import { cuentaAutorizada, cuentasDeLista, esCuentaDeServicio } from "./cuentas.js";

const INVENTARIO = "inventario@proyecto.iam.gserviceaccount.com";

describe("esCuentaDeServicio", () => {
  it("reconoce las cuentas de servicio de Google", () => {
    for (const email of [INVENTARIO, "123-compute@developer.gserviceaccount.com", "proyecto@appspot.gserviceaccount.com", "X@P.IAM.GSERVICEACCOUNT.COM"]) {
      expect(esCuentaDeServicio(email)).toBe(true);
    }
  });

  it("no confunde con ellas el correo de una persona", () => {
    for (const email of ["it@example.com", "ana@gserviceaccount.com.example.com", "gserviceaccount.com@example.com"]) {
      expect(esCuentaDeServicio(email)).toBe(false);
    }
  });
});

describe("cuentasDeLista", () => {
  it("separa por comas, quita espacios y vacíos y pasa a minúsculas", () => {
    expect(cuentasDeLista(` ${INVENTARIO.toUpperCase()} , ,otra@p.iam.gserviceaccount.com`)).toEqual(
      new Set([INVENTARIO, "otra@p.iam.gserviceaccount.com"]),
    );
  });

  it("sin variable da una lista vacía", () => {
    expect(cuentasDeLista(undefined)).toEqual(new Set());
    expect(cuentasDeLista("")).toEqual(new Set());
  });
});

describe("cuentaAutorizada", () => {
  const lista = cuentasDeLista(INVENTARIO);

  it("deja pasar a una persona aunque no esté en la lista", () => {
    expect(cuentaAutorizada("it@example.com", lista)).toBe(true);
  });

  it("deja pasar a la cuenta de servicio del inventario", () => {
    expect(cuentaAutorizada(INVENTARIO, lista)).toBe(true);
  });

  it("rechaza la cuenta de servicio de otro proyecto con la audiencia correcta", () => {
    expect(cuentaAutorizada("atacante@otro-proyecto.iam.gserviceaccount.com", lista)).toBe(false);
  });

  it("sin lista rechaza todas las cuentas de servicio, también la del inventario", () => {
    expect(cuentaAutorizada(INVENTARIO, new Set())).toBe(false);
  });
});
