import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, EtiquetaEstado, Tabla } from "../kit/index.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
  persona?: string;
  devolucion?: string;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** «2026-12-15» como «15 de diciembre de 2026»; si no tiene ese formato, el texto tal cual. */
export function fechaLarga(texto: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  const mes = MESES[Number(partes?.[2]) - 1];
  if (!partes || !mes) return texto;
  return `${Number(partes[3])} de ${mes} de ${partes[1]}`;
}

/** Pide la lista a GET /api/equipos y la enseña; si la API falla, enseña su mensaje tal cual. */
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

  const devolver = (id: string) => {
    setError(null);
    api<Equipo>(sesion, `/api/equipos/${encodeURIComponent(id)}/devolucion`, { metodo: "POST" })
      .then((devuelto) => {
        setEquipos((actuales) => actuales?.map((e) => (e.id === devuelto.id ? devuelto : e)) ?? null);
      })
      .catch((motivo: unknown) => {
        setError(motivo instanceof Error ? motivo.message : String(motivo));
      });
  };

  return (
    <section aria-labelledby="equipos-lista">
      <h2 id="equipos-lista">Equipos</h2>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {equipos && (
        <Tabla
          etiqueta="Equipos"
          columnas={[
            { id: "nombre", titulo: "Equipo" },
            { id: "estado", titulo: "Estado" },
            { id: "persona", titulo: "Persona" },
            { id: "devolucion", titulo: "Devolución" },
            { id: "accion", titulo: "Acción" },
          ]}
          filas={equipos.map((equipo) => ({
            id: equipo.id,
            nombre: equipo.nombre,
            estado: <EtiquetaEstado texto={equipo.prestado ? "Prestado" : "No prestado"} tono={equipo.prestado ? "error" : "exito"} />,
            persona: equipo.prestado ? (equipo.persona ?? "") : "",
            devolucion: equipo.prestado && equipo.devolucion ? fechaLarga(equipo.devolucion) : "",
            accion: equipo.prestado ? <Boton alPulsar={() => { devolver(equipo.id); }}>{`Devolver ${equipo.nombre}`}</Boton> : "",
          }))}
          vacia="Todavía no hay equipos"
        />
      )}
    </section>
  );
}
