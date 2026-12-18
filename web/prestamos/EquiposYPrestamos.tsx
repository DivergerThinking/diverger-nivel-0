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
 * Enseña la cuenta con la que se ha entrado y la lista de equipos con su estado, de GET /api/equipos; presta un equipo
 * libre con POST /api/equipos/{id}/prestamo y apunta la devolución de uno prestado con POST /api/equipos/{id}/devolucion.
 * Si la API falla, enseña su mensaje tal cual.
 */
export function EquiposYPrestamos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<EquipoConEstado[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [idDevuelto, setIdDevuelto] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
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
  const prestados = (equipos ?? []).filter((e) => e.prestado);
  const aDevolver = prestados.some((e) => e.id === idDevuelto) ? idDevuelto : (prestados[0]?.id ?? null);

  /** Lanza la operación sobre el equipo y, si sale bien, lo cambia en la lista y enseña el aviso de éxito. */
  const enviar = (ruta: string, cuerpo: unknown, aviso: (equipo: EquipoConEstado) => string, alTerminar: () => void) => {
    setEnviando(true);
    setError(null);
    setHecho(null);
    api<EquipoConEstado>(sesion, ruta, { metodo: "POST", cuerpo })
      .then((equipo) => {
        setEquipos((lista) => (lista ?? []).map((e) => (e.id === equipo.id ? equipo : e)));
        setHecho(aviso(equipo));
        alTerminar();
      })
      .catch((motivo: unknown) => {
        setError(mensajeDe(motivo));
      })
      .finally(() => {
        setEnviando(false);
      });
  };

  const prestar = () => {
    if (!elegido) return;
    enviar(
      `/api/equipos/${encodeURIComponent(elegido)}/prestamo`,
      { persona, devolucion },
      (equipo) => `«${equipo.nombre}» prestado a ${equipo.persona ?? ""} hasta el ${equipo.devolucion ?? ""}.`,
      () => {
        setId(null);
        setPersona("");
        setDevolucion("");
      },
    );
  };

  const devolver = () => {
    if (!aDevolver) return;
    enviar(`/api/equipos/${encodeURIComponent(aDevolver)}/devolucion`, undefined, (equipo) => `«${equipo.nombre}» devuelto: ya está libre.`, () => {
      setIdDevuelto(null);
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
      {hecho && <Aviso tipo="exito">{hecho}</Aviso>}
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
      {prestados.length > 0 && (
        <Formulario etiqueta="Apuntar una devolución" operacion="prestamos.devolverEquipo" alEnviar={devolver}>
          <Selector
            etiqueta="Equipo prestado"
            nombre="id"
            opciones={prestados.map((e) => ({ id: e.id, texto: `${e.nombre} (${e.persona ?? ""})` }))}
            valor={aDevolver}
            alCambiar={setIdDevuelto}
          />
          <Boton variante="primario" enviar desactivado={enviando}>
            Apuntar devolución
          </Boton>
        </Formulario>
      )}
    </section>
  );
}
