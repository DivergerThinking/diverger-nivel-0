import { useCallback, useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario, Selector, Tabla } from "../kit/index.js";

/** Un equipo como lo devuelve GET /api/equipos (prestamos.listarEquipos). */
interface EquipoDeLaApi {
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
  { id: "accion", titulo: "Acción" },
];

/** La fecha AAAA-MM-DD de la API como DD/MM/AAAA. */
function fechaDeLaPantalla(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-");
  return `${dia ?? ""}/${mes ?? ""}/${anio ?? ""}`;
}

const mensajeDe = (motivo: unknown) => (motivo instanceof Error ? motivo.message : String(motivo));

/**
 * Equipos (pantalla prestamos-equipos, HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02 y HU-PRE-03): la que se abre al entrar. Enseña el
 * correo de la sesión iniciada y la lista de equipos, con su estado y, en los prestados, la persona, la fecha de devolución
 * y el botón para apuntar la devolución. Debajo, el formulario para prestar un equipo libre, que se envía también incompleto
 * para que se vea el mensaje de la API. Después de cada préstamo o devolución, también si falla, se vuelve a pedir la lista.
 * Si la API falla, enseña su mensaje tal cual.
 */
export function Equipos({ sesion }: { sesion: Sesion }) {
  const [lista, setLista] = useState<EquipoDeLaApi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [equipo, setEquipo] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [enviando, setEnviando] = useState(false);

  const pedirLista = useCallback(() => api<EquipoDeLaApi[]>(sesion, "/api/equipos"), [sesion]);

  useEffect(() => {
    let vigente = true;
    pedirLista().then(
      (equipos) => {
        if (vigente) setLista(equipos);
      },
      (motivo: unknown) => {
        if (vigente) setError(mensajeDe(motivo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [pedirLista]);

  const libres = (lista ?? []).filter((e) => !e.prestado);
  // Sin elegir, o si el elegido ya no está libre, el formulario propone el primer equipo libre.
  const elegido = libres.some((e) => e.id === equipo) ? equipo : (libres[0]?.id ?? null);

  /** Lanza una acción sobre la API y después, también si falla, vuelve a pedir la lista. Si falla, enseña su mensaje. */
  async function actuar(accion: () => Promise<unknown>) {
    setEnviando(true);
    setError(null);
    try {
      await accion();
    } catch (motivo: unknown) {
      setError(mensajeDe(motivo));
    }
    try {
      setLista(await pedirLista());
    } catch {
      // Se queda la lista anterior; el aviso enseña, si lo hay, el error de la acción.
    } finally {
      setEnviando(false);
    }
  }

  async function prestar() {
    if (!elegido) return;
    await actuar(async () => {
      await api(sesion, `/api/equipos/${encodeURIComponent(elegido)}/prestamo`, { metodo: "POST", cuerpo: { persona, devolucion } });
      setPersona("");
      setDevolucion("");
    });
  }

  async function devolver(id: string) {
    await actuar(() => api(sesion, `/api/equipos/${encodeURIComponent(id)}/devolucion`, { metodo: "POST" }));
  }

  const filas = (lista ?? []).map((e) => ({
    id: e.id,
    nombre: e.nombre,
    estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Libre"} tono={e.prestado ? "neutro" : "exito"} />,
    persona: e.prestado ? e.persona : "",
    devolucion: e.prestado && e.devolucion ? fechaDeLaPantalla(e.devolucion) : "",
    accion: e.prestado ? (
      <Boton
        operacion="prestamos.devolverEquipo"
        desactivado={enviando}
        alPulsar={() => {
          void devolver(e.id);
        }}
      >
        Devolver
      </Boton>
    ) : (
      ""
    ),
  }));

  return (
    <section aria-labelledby="prestamos-equipos">
      <h2 id="prestamos-equipos">Equipos</h2>
      <p>Sesión iniciada como {sesion.persona.email}</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {lista && <Tabla etiqueta="Equipos" operacion="prestamos.listarEquipos" columnas={COLUMNAS} filas={filas} vacia="Todavía no hay equipos" />}
      {libres.length > 0 && (
        <Formulario
          etiqueta="Prestar un equipo"
          operacion="prestamos.prestarEquipo"
          alEnviar={() => {
            void prestar();
          }}
        >
          <Selector etiqueta="Equipo" nombre="id" opciones={libres.map((e) => ({ id: e.id, texto: e.nombre }))} valor={elegido} alCambiar={setEquipo} />
          <Campo etiqueta="Persona" nombre="persona" valor={persona} alCambiar={setPersona} />
          <Campo etiqueta="Fecha de devolución" nombre="devolucion" tipo="date" valor={devolucion} alCambiar={setDevolucion} />
          <Boton variante="primario" enviar desactivado={enviando}>
            Prestar
          </Boton>
        </Formulario>
      )}
    </section>
  );
}
