import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, EtiquetaEstado, Tabla } from "../kit/index.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
  persona?: string;
  devolucion?: string;
}

const COLUMNAS = [
  { id: "nombre", titulo: "Equipo" },
  { id: "estado", titulo: "Estado" },
  { id: "persona", titulo: "Prestado a" },
  { id: "devolucion", titulo: "Devolución" },
];

/** Lista de equipos (HU-API-01): pide GET /api/equipos con el token de la sesión y enseña cada equipo con su estado;
 * los prestados, con la persona y la fecha de devolución. Si la API falla, enseña su mensaje tal cual y ningún equipo. */
export function ListaEquipos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<Equipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Equipo[]>(sesion, "/api/equipos")
      .then(setEquipos)
      .catch((motivo: unknown) => {
        setError(motivo instanceof Error ? motivo.message : String(motivo));
      });
  }, [sesion]);

  return (
    <section aria-labelledby="prestamos-lista">
      <h2 id="prestamos-lista">Lista de equipos</h2>
      {equipos && (
        <Tabla
          etiqueta="Equipos"
          columnas={COLUMNAS}
          filas={equipos.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Libre"} tono={e.prestado ? "error" : "exito"} />,
            persona: e.prestado ? e.persona : "",
            devolucion: e.prestado ? e.devolucion : "",
          }))}
          vacia="No hay equipos dados de alta."
        />
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </section>
  );
}
