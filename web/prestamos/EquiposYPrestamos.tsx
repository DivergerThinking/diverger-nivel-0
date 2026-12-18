import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario, Selector, Tabla } from "../kit/index.js";

interface EquipoConEstado {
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

const mensajeDe = (motivo: unknown) => (motivo instanceof Error ? motivo.message : String(motivo));

/**
 * Enseña la cuenta con la que se ha entrado y la lista de equipos con su estado, de GET /api/equipos, y presta un equipo
 * libre con POST /api/equipos/{id}/prestamo; si la API falla, enseña su mensaje tal cual.
 */
export function EquiposYPrestamos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<EquipoConEstado[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [prestado, setPrestado] = useState<EquipoConEstado | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vigente = true;
    api<EquipoConEstado[]>(sesion, "/api/equipos")
      .then((lista) => {
        if (vigente) setEquipos(lista);
      })
      .catch((motivo: unknown) => {
        if (vigente) setError(mensajeDe(motivo));
      });
    return () => {
      vigente = false;
    };
  }, [sesion]);

  const libres = (equipos ?? []).filter((e) => !e.prestado);
  // Con un solo paso menos se apunta antes: si no se ha elegido otro, el primer equipo libre.
  const elegido = libres.some((e) => e.id === id) ? id : (libres[0]?.id ?? null);

  const prestar = () => {
    if (!elegido) return;
    setEnviando(true);
    setError(null);
    setPrestado(null);
    api<EquipoConEstado>(sesion, `/api/equipos/${encodeURIComponent(elegido)}/prestamo`, { metodo: "POST", cuerpo: { persona, devolucion } })
      .then((equipo) => {
        setEquipos((lista) => (lista ?? []).map((e) => (e.id === equipo.id ? equipo : e)));
        setPrestado(equipo);
        setId(null);
        setPersona("");
        setDevolucion("");
      })
      .catch((motivo: unknown) => {
        setError(mensajeDe(motivo));
      })
      .finally(() => {
        setEnviando(false);
      });
  };

  const filas = (equipos ?? []).map((e) => ({
    id: e.id,
    nombre: e.nombre,
    estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Libre"} tono={e.prestado ? "error" : "exito"} />,
    persona: e.persona ?? "",
    devolucion: e.devolucion ?? "",
  }));

  return (
    <section aria-labelledby="prestamos-equipos">
      <h2 id="prestamos-equipos">Equipos y préstamos</h2>
      <p>Has entrado como {sesion.persona.email}.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {prestado && (
        <Aviso tipo="exito">
          «{prestado.nombre}» prestado a {prestado.persona} hasta el {prestado.devolucion}.
        </Aviso>
      )}
      {equipos && (
        <Tabla etiqueta="Equipos" operacion="prestamos.listarEquipos" columnas={COLUMNAS} filas={filas} vacia="No hay equipos dados de alta." />
      )}
      {libres.length > 0 && (
        <Formulario etiqueta="Prestar un equipo" operacion="prestamos.prestarEquipo" alEnviar={prestar}>
          <Selector etiqueta="Equipo" nombre="id" opciones={libres.map((e) => ({ id: e.id, texto: e.nombre }))} valor={elegido} alCambiar={setId} />
          <Campo etiqueta="Persona" nombre="persona" valor={persona} alCambiar={setPersona} obligatorio />
          <Campo etiqueta="Fecha de devolución" nombre="devolucion" tipo="date" valor={devolucion} alCambiar={setDevolucion} obligatorio />
          <Boton variante="primario" enviar desactivado={enviando}>
            Prestar
          </Boton>
        </Formulario>
      )}
    </section>
  );
}
