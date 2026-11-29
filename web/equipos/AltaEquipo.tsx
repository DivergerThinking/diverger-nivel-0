import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, Formulario } from "../kit/index.js";

interface Equipo {
  id: string;
  nombre: string;
  prestado: boolean;
}

/** Da de alta un equipo con POST /api/equipos; enseña el equipo creado o, si la API falla, su mensaje tal cual. */
export function AltaEquipo({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [creado, setCreado] = useState<Equipo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const darDeAlta = () => {
    setError(null);
    api<Equipo>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } })
      .then((equipo) => {
        setCreado(equipo);
        setNombre("");
      })
      .catch((motivo: unknown) => {
        setCreado(null);
        setError(motivo instanceof Error ? motivo.message : String(motivo));
      });
  };

  return (
    <section aria-labelledby="equipos-alta">
      <h2 id="equipos-alta">Alta de equipo</h2>
      <Formulario etiqueta="Dar de alta un equipo" alEnviar={darDeAlta}>
        <Campo etiqueta="Nombre del equipo" valor={nombre} alCambiar={setNombre} />
        <Boton variante="primario" enviar>
          Dar de alta
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {creado && (
        <Aviso tipo="exito">
          {`${creado.nombre}: ${creado.prestado ? "prestado" : "no prestado"}`}
        </Aviso>
      )}
    </section>
  );
}
