import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, EtiquetaEstado, Tabla } from "../kit/index.js";

/** Un equipo de GET /api/equipos (prestamos.listarEquipos): los prestados llevan la persona y la devolución. */
type EstadoEquipo =
  | { id: string; nombre: string; prestado: false }
  | { id: string; nombre: string; prestado: true; persona: string; devolucion: string };

export const SIN_EQUIPOS = "Todavía no hay equipos. Da de alta el primero en “Alta de equipos”.";

/** «2099-11-20» como «20/11/2099». */
function comoFecha(aaaammdd: string): string {
  const [anio, mes, dia] = aaaammdd.split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : aaaammdd;
}

/**
 * Equipos (HU-ACC-01, HU-EQU-02): la pantalla que se abre al entrar. Pide a GET /api/equipos los equipos de la oficina y
 * los enseña con su estado y, en los prestados, la persona y la fecha de devolución. Sin equipos, remite a «Alta de
 * equipos», la otra entrada del menú. Si la API falla, enseña su mensaje tal cual:
 * sin una sesión válida (HU-ACC-03), «Inicia sesión con Google.» y ningún equipo.
 */
export function Equipos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<EstadoEquipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api<EstadoEquipo[]>(sesion, "/api/equipos").then(
      (lista) => {
        if (!vigente) return;
        setError(null);
        setEquipos(lista);
      },
      (motivo: unknown) => {
        if (vigente) setError(motivo instanceof Error ? motivo.message : String(motivo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [sesion]);

  return (
    <section aria-labelledby="prestamos-equipos">
      <h2 id="prestamos-equipos">Equipos de la oficina</h2>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {equipos && (
        <Tabla
          etiqueta="Equipos de la oficina"
          operacion="prestamos.listarEquipos"
          vacia={SIN_EQUIPOS}
          columnas={[
            { id: "nombre", titulo: "Equipo" },
            { id: "estado", titulo: "Estado" },
            { id: "persona", titulo: "Persona" },
            { id: "devolucion", titulo: "Devolución" },
          ]}
          filas={equipos.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Sin prestar"} tono={e.prestado ? "error" : "exito"} />,
            persona: e.prestado ? e.persona : "",
            devolucion: e.prestado ? comoFecha(e.devolucion) : "",
          }))}
        />
      )}
    </section>
  );
}
