import { useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario, Tabla } from "../kit/index.js";

/** Un equipo como lo devuelven POST /api/equipos (equipos.crearEquipo) y GET /api/equipos (prestamos.listarEquipos). */
interface EquipoDeLaApi {
  id: string;
  nombre: string;
  prestado: boolean;
}

const COLUMNAS = [
  { id: "nombre", titulo: "Equipo" },
  { id: "estado", titulo: "Estado" },
];

/**
 * Alta de equipos (pantalla equipos-alta, HU-EQU-01). La persona escribe el nombre y da de alta el equipo; después de
 * cada alta se vuelve a pedir la lista de equipos, donde el nuevo sale como «Libre». Si la lista no responde, se enseñan
 * los equipos dados de alta desde esta pantalla. El formulario se envía también con el nombre vacío, para que se vea el
 * mensaje de la API tal cual.
 */
export function AltaEquipos({ sesion }: { sesion: Sesion }) {
  const [nombre, setNombre] = useState("");
  const [creados, setCreados] = useState<EquipoDeLaApi[]>([]);
  const [lista, setLista] = useState<EquipoDeLaApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function darDeAlta() {
    setEnviando(true);
    setError(null);
    try {
      const equipo = await api<EquipoDeLaApi>(sesion, "/api/equipos", { metodo: "POST", cuerpo: { nombre } });
      setNombre("");
      setCreados((anteriores) => [...anteriores, equipo]);
      setLista(await api<EquipoDeLaApi[]>(sesion, "/api/equipos").catch(() => null));
    } catch (motivo: unknown) {
      setError(motivo instanceof Error ? motivo.message : String(motivo));
    } finally {
      setEnviando(false);
    }
  }

  const filas = (lista ?? creados).map((e) => ({
    id: e.id,
    nombre: e.nombre,
    estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Libre"} tono={e.prestado ? "neutro" : "exito"} />,
  }));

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
      <Tabla etiqueta="Equipos" operacion="prestamos.listarEquipos" columnas={COLUMNAS} filas={filas} vacia="Todavía no has dado de alta ningún equipo." />
    </section>
  );
}
