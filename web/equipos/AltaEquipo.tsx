import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario } from "../kit/index.js";

interface EquipoCreado {
  id: string;
  nombre: string;
  prestado: boolean;
}

/** Alta de equipo (HU-EQU-01): da de alta un equipo con POST /api/equipos y enseña el equipo creado. Si la API
 * falla, enseña su mensaje tal cual. */
export function AltaEquipo({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [creado, setCreado] = useState<EquipoCreado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const darDeAlta = () => {
    setEnviando(true);
    setError(null);
    setCreado(null);
    api<EquipoCreado>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } })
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
      <h2 id="equipos-alta">Alta de equipo</h2>
      <Formulario etiqueta="Dar de alta un equipo" alEnviar={darDeAlta}>
        <Campo etiqueta="Nombre del equipo" valor={nombre} alCambiar={setNombre} />
        <Boton variante="primario" enviar desactivado={enviando}>
          Dar de alta
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {creado && (
        <>
          <Aviso tipo="exito">Equipo «{creado.nombre}» dado de alta.</Aviso>
          <p>
            {creado.nombre} <EtiquetaEstado texto={creado.prestado ? "Prestado" : "No prestado"} tono={creado.prestado ? "error" : "exito"} />
          </p>
        </>
      )}
    </section>
  );
}
