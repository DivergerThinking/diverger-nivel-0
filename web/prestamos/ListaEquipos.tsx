import { useCallback, useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, EtiquetaEstado, Tabla } from "../kit/index.js";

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
  { id: "accion", titulo: "Acción" },
];

function mensajeDe(motivo: unknown): string {
  return motivo instanceof Error ? motivo.message : String(motivo);
}

/** Lista de equipos (HU-API-01, HU-EQU-02, HU-PRE-02): pide GET /api/equipos con el token de la sesión y enseña cada
 * equipo con su estado; los prestados, con la persona y la fecha de devolución. Cada equipo tiene su botón para apuntar
 * la devolución con POST /api/equipos/{id}/devolucion. Si la API falla, enseña su mensaje tal cual. */
export function ListaEquipos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<Equipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devuelto, setDevuelto] = useState<Equipo | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => api<Equipo[]>(sesion, "/api/equipos").then(setEquipos), [sesion]);

  useEffect(() => {
    cargar().catch((motivo: unknown) => {
      setError(mensajeDe(motivo));
    });
  }, [cargar]);

  const devolver = (equipo: Equipo) => {
    setEnviando(true);
    setError(null);
    setDevuelto(null);
    api<Equipo>(sesion, `/api/equipos/${encodeURIComponent(equipo.id)}/devolucion`, { metodo: "POST" })
      .then((resultado) => {
        setDevuelto(resultado);
        return cargar();
      })
      .catch((motivo: unknown) => {
        setError(mensajeDe(motivo));
      })
      .finally(() => {
        setEnviando(false);
      });
  };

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
            accion: (
              <Boton
                desactivado={enviando}
                alPulsar={() => {
                  devolver(e);
                }}
              >
                {`Devolver «${e.nombre}»`}
              </Boton>
            ),
          }))}
          vacia="No hay equipos dados de alta."
        />
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {devuelto && <Aviso tipo="exito">{`«${devuelto.nombre}» devuelto: ya está libre.`}</Aviso>}
    </section>
  );
}
