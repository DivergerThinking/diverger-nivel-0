import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario } from "../kit/index.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
}

/** Da de alta un equipo con POST /api/equipos y enseña el equipo creado; si la API falla, enseña su mensaje tal cual. */
export function AltaEquipos({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [creado, setCreado] = useState<Equipo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const darDeAlta = () => {
    setEnviando(true);
    setError(null);
    setCreado(null);
    api<Equipo>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } })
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
    <section aria-labelledby="equipos-alta">
      <h2 id="equipos-alta">Alta de equipos</h2>
      <Formulario etiqueta="Dar de alta un equipo" operacion="equipos.crearEquipo" alEnviar={darDeAlta}>
        <Campo etiqueta="Nombre del equipo" nombre="nombre" valor={nombre} alCambiar={setNombre} />
        <Boton variante="primario" enviar desactivado={enviando}>
          Dar de alta
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {creado && (
        <Aviso tipo="exito">
          Equipo «{creado.nombre}» dado de alta. <EtiquetaEstado texto={creado.prestado ? "Prestado" : "No prestado"} tono={creado.prestado ? "error" : "exito"} />
        </Aviso>
      )}
    </section>
  );
}
