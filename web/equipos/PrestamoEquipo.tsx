import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, Formulario, Selector } from "../kit/index.js";
import { fechaLarga } from "./ListaEquipos.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
  persona?: string;
  devolucion?: string;
}

/**
 * Apunta el préstamo de un equipo con POST /api/equipos/{id}/prestamo; enseña el equipo prestado o, si la API falla,
 * su mensaje tal cual.
 */
export function PrestamoEquipo({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [equipo, setEquipo] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [prestado, setPrestado] = useState<Equipo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mostrarError = (motivo: unknown) => {
    setError(motivo instanceof Error ? motivo.message : String(motivo));
  };

  useEffect(() => {
    api<Equipo[]>(sesion, "/api/equipos").then(setEquipos).catch(mostrarError);
  }, [sesion]);

  const apuntar = () => {
    setError(null);
    setPrestado(null);
    if (equipo === null) {
      setError("Elige el equipo que se presta");
      return;
    }
    api<Equipo>(sesion, `/api/equipos/${encodeURIComponent(equipo)}/prestamo`, { metodo: "POST", cuerpo: { persona, devolucion } })
      .then((resultado) => {
        setPrestado(resultado);
        setEquipos((actuales) => actuales.map((e) => (e.id === resultado.id ? resultado : e)));
        setEquipo(null);
        setPersona("");
        setDevolucion("");
      })
      .catch(mostrarError);
  };

  return (
    <section aria-labelledby="equipos-prestamo">
      <h2 id="equipos-prestamo">Apuntar préstamo</h2>
      <Formulario etiqueta="Apuntar un préstamo" alEnviar={apuntar}>
        <Selector etiqueta="Equipo" opciones={equipos.map((e) => ({ id: e.id, texto: e.nombre }))} valor={equipo} alCambiar={setEquipo} />
        <Campo etiqueta="Persona" valor={persona} alCambiar={setPersona} />
        <Campo etiqueta="Fecha de devolución" tipo="date" valor={devolucion} alCambiar={setDevolucion} />
        <Boton variante="primario" enviar>
          Apuntar préstamo
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {prestado && (
        <Aviso tipo="exito">
          {`${prestado.nombre}: prestado a ${prestado.persona ?? ""} hasta el ${fechaLarga(prestado.devolucion ?? "")}`}
        </Aviso>
      )}
    </section>
  );
}
