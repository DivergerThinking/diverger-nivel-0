import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario } from "../kit/index.js";

/** El equipo como lo devuelve POST /api/equipos (spec/contextos/equipos/api.openapi.json). */
interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
}

/**
 * Alta de equipos (equipos-alta, HU-EQU-01): da de alta un equipo con su nombre y enseña el creado, sin prestar. Se
 * puede enviar con el nombre vacío para que se vea el mensaje de la API, que se enseña tal cual.
 */
export function AltaEquipo({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [creado, setCreado] = useState<Equipo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const darDeAlta = () => {
    setEnviando(true);
    setError(null);
    setCreado(null);
    void api<Equipo>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } })
      .then((equipo) => {
        setCreado(equipo);
        setNombre("");
      })
      .catch((motivo: unknown) => {
        setError(motivo instanceof Error ? motivo.message : String(motivo));
      })
      .finally(() => {
        setEnviando(false);
      });
  };

  return (
    <section aria-labelledby="equipos-alta-titulo">
      <h2 id="equipos-alta-titulo">Alta de equipos</h2>
      <Formulario etiqueta="Dar de alta un equipo" operacion="equipos.crearEquipo" alEnviar={darDeAlta}>
        <Campo etiqueta="Nombre del equipo" nombre="nombre" valor={nombre} alCambiar={setNombre} />
        <Boton variante="primario" enviar desactivado={enviando}>
          Dar de alta
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {creado && (
        <Aviso tipo="exito">
          Equipo dado de alta: {creado.nombre}{" "}
          <EtiquetaEstado texto={creado.prestado ? "Prestado" : "No prestado"} tono={creado.prestado ? "error" : "exito"} />
        </Aviso>
      )}
    </section>
  );
}
