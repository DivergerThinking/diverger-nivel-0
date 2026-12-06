import { useCallback, useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, Formulario, ListaVacia, Selector } from "../kit/index.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
  persona?: string;
  devolucion?: string;
}

/** Prestar un equipo (HU-PRE-01): elige un equipo libre de GET /api/equipos (el primero ya viene elegido), escribe la
 * persona y la fecha de devolución y guarda el préstamo con POST /api/equipos/{id}/prestamo. Si la API falla, enseña su
 * mensaje tal cual. */
export function PrestarEquipo({ sesion }: { sesion: Sesion }) {
  const [libres, setLibres] = useState<Equipo[] | null>(null);
  const [equipo, setEquipo] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [prestado, setPrestado] = useState<Equipo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(
    () =>
      api<Equipo[]>(sesion, "/api/equipos").then((equipos) => {
        const disponibles = equipos.filter((e) => !e.prestado);
        setLibres(disponibles);
        setEquipo((elegido) => (disponibles.some((e) => e.id === elegido) ? elegido : (disponibles[0]?.id ?? null)));
      }),
    [sesion],
  );

  useEffect(() => {
    cargar().catch((motivo: unknown) => {
      setError(motivo instanceof Error ? motivo.message : String(motivo));
    });
  }, [cargar]);

  const prestar = () => {
    if (!equipo) return;
    setEnviando(true);
    setError(null);
    setPrestado(null);
    api<Equipo>(sesion, `/api/equipos/${encodeURIComponent(equipo)}/prestamo`, { metodo: "POST", cuerpo: { persona, devolucion } })
      .then((resultado) => {
        setPrestado(resultado);
        setPersona("");
        setDevolucion("");
        return cargar();
      })
      .catch((motivo: unknown) => {
        setError(motivo instanceof Error ? motivo.message : String(motivo));
      })
      .finally(() => {
        setEnviando(false);
      });
  };

  return (
    <section aria-labelledby="prestamos-prestar">
      <h2 id="prestamos-prestar">Prestar un equipo</h2>
      {libres && libres.length === 0 && <ListaVacia mensaje="No hay equipos libres para prestar." />}
      {libres && libres.length > 0 && (
        <Formulario etiqueta="Prestar un equipo" alEnviar={prestar}>
          <Selector etiqueta="Equipo" opciones={libres.map((e) => ({ id: e.id, texto: e.nombre }))} valor={equipo} alCambiar={setEquipo} obligatorio />
          <Campo etiqueta="Persona" valor={persona} alCambiar={setPersona} obligatorio />
          <Campo etiqueta="Fecha de devolución" tipo="date" valor={devolucion} alCambiar={setDevolucion} descripcion="AAAA-MM-DD" obligatorio />
          <Boton variante="primario" enviar desactivado={enviando}>
            Prestar
          </Boton>
        </Formulario>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {prestado && (
        <Aviso tipo="exito">
          «{prestado.nombre}» prestado a {prestado.persona} hasta el {prestado.devolucion}.
        </Aviso>
      )}
    </section>
  );
}
