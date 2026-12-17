import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, EtiquetaEstado, Tabla } from "../kit/index.js";

/** Un equipo como lo devuelve GET /api/equipos (prestamos.listarEquipos). */
interface EquipoDeLaApi {
  id: string;
  nombre: string;
  prestado: boolean;
  persona?: string;
  devolucion?: string;
}

const COLUMNAS = [
  { id: "nombre", titulo: "Equipo" },
  { id: "estado", titulo: "Estado" },
  { id: "persona", titulo: "Persona" },
  { id: "devolucion", titulo: "Devolución" },
];

/** La fecha AAAA-MM-DD de la API como DD/MM/AAAA. */
function fechaDeLaPantalla(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-");
  return `${dia ?? ""}/${mes ?? ""}/${anio ?? ""}`;
}

/**
 * Equipos (pantalla prestamos-equipos, HU-ACC-01 y HU-EQU-02): la que se abre al entrar. Enseña el correo de la sesión iniciada y la
 * lista de equipos, con su estado y, en los prestados, la persona y la fecha de devolución. Si la API falla, enseña su
 * mensaje tal cual y ningún equipo.
 */
export function Equipos({ sesion }: { sesion: Sesion }) {
  const [lista, setLista] = useState<EquipoDeLaApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api<EquipoDeLaApi[]>(sesion, "/api/equipos").then(
      (equipos) => {
        if (vigente) setLista(equipos);
      },
      (motivo: unknown) => {
        if (vigente) setError(motivo instanceof Error ? motivo.message : String(motivo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [sesion]);

  const filas = (lista ?? []).map((e) => ({
    id: e.id,
    nombre: e.nombre,
    estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Libre"} tono={e.prestado ? "neutro" : "exito"} />,
    persona: e.prestado ? e.persona : "",
    devolucion: e.prestado && e.devolucion ? fechaDeLaPantalla(e.devolucion) : "",
  }));

  return (
    <section aria-labelledby="prestamos-equipos">
      <h2 id="prestamos-equipos">Equipos</h2>
      <p>Sesión iniciada como {sesion.persona.email}</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {lista && <Tabla etiqueta="Equipos" operacion="prestamos.listarEquipos" columnas={COLUMNAS} filas={filas} vacia="Todavía no hay equipos" />}
    </section>
  );
}
