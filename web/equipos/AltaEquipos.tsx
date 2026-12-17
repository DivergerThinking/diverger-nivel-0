import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario, Tabla } from "../kit/index.js";

/** La respuesta de POST /api/equipos (equipos.crearEquipo). */
interface EquipoCreado {
  id: string;
  nombre: string;
  prestado: false;
}

/** Un equipo de GET /api/equipos (prestamos.listarEquipos). */
interface EstadoEquipo {
  id: string;
  nombre: string;
  prestado: boolean;
}

/**
 * Alta de equipos (HU-EQU-01): da de alta un equipo con POST /api/equipos y, después de cada alta, enseña los equipos
 * dados de alta con su estado, que pide a GET /api/equipos. Si la lista no responde, el equipo recién creado sale
 * «Sin prestar», como dice el alta. Si el alta falla, enseña el mensaje de la API tal cual.
 */
export function AltaEquipos({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [altas, setAltas] = useState<EstadoEquipo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function darDeAlta() {
    setError(null);
    setEnviando(true);
    try {
      const creado = await api<EquipoCreado>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } });
      setNombre("");
      const estados = await api<EstadoEquipo[]>(sesion, "/api/equipos").catch((): EstadoEquipo[] => []);
      const porId = new Map(estados.map((e) => [e.id, e]));
      setAltas((anteriores) =>
        [...anteriores, creado].map((equipo) => {
          const estado = porId.get(equipo.id);
          return { id: equipo.id, nombre: estado?.nombre ?? equipo.nombre, prestado: estado?.prestado ?? equipo.prestado };
        }),
      );
    } catch (motivo: unknown) {
      setError(motivo instanceof Error ? motivo.message : String(motivo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-labelledby="equipos-alta">
      <h2 id="equipos-alta">Alta de equipos</h2>
      <Formulario
        etiqueta="Dar de alta un equipo"
        operacion="equipos.crearEquipo"
        alEnviar={() => {
          void darDeAlta();
        }}
      >
        <Campo etiqueta="Nombre del equipo" nombre="nombre" valor={nombre} alCambiar={setNombre} />
        <Boton variante="primario" enviar desactivado={enviando}>
          Dar de alta
        </Boton>
      </Formulario>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {altas.length > 0 && (
        <Tabla
          etiqueta="Equipos dados de alta"
          operacion="prestamos.listarEquipos"
          columnas={[
            { id: "nombre", titulo: "Equipo" },
            { id: "estado", titulo: "Estado" },
          ]}
          filas={altas.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Sin prestar"} tono={e.prestado ? "error" : "exito"} />,
          }))}
        />
      )}
    </section>
  );
}
