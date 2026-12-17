import { useEffect, useState } from "react";
import { api, type Sesion } from "../pantallas.js";
import { Aviso, Boton, Campo, EtiquetaEstado, Formulario, Selector, Tabla } from "../kit/index.js";

/** Un equipo de GET /api/equipos (prestamos.listarEquipos): los prestados llevan la persona y la devolución. */
type EstadoEquipo =
  | { id: string; nombre: string; prestado: false }
  | { id: string; nombre: string; prestado: true; persona: string; devolucion: string };

export const SIN_EQUIPOS = "Todavía no hay equipos. Da de alta el primero en “Alta de equipos”.";

/** «2099-11-20» como «20/11/2099». */
function comoFecha(aaaammdd: string): string {
  const [anio, mes, dia] = aaaammdd.split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : aaaammdd;
}

const mensajeDe = (motivo: unknown): string => (motivo instanceof Error ? motivo.message : String(motivo));

/**
 * Equipos (HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02, HU-PRE-03, HU-PRE-04): la pantalla que se abre al entrar. Pide a
 * GET /api/equipos los equipos de la oficina y los enseña con su estado y, solo en los prestados, la persona y la fecha
 * de devolución como DD/MM/AAAA, para saber a quién reclamar cada uno. Sin equipos,
 * remite a «Alta de equipos», la otra entrada del menú. Con su formulario se presta un equipo sin prestar
 * (POST /api/equipos/{id}/prestamo), y con el botón de su fila se apunta la devolución de uno prestado
 * (POST /api/equipos/{id}/devolucion); después, también si falla, la lista se vuelve a pedir. Si la API falla, enseña su
 * mensaje tal cual: sin una sesión válida (HU-ACC-03), «Inicia sesión con Google.» y ningún equipo.
 */
export function Equipos({ sesion }: { sesion: Sesion }) {
  const [equipos, setEquipos] = useState<EstadoEquipo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargas, setRecargas] = useState(0);
  const [equipo, setEquipo] = useState<string | null>(null);
  const [persona, setPersona] = useState("");
  const [devolucion, setDevolucion] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vigente = true;
    api<EstadoEquipo[]>(sesion, "/api/equipos").then(
      (lista) => {
        if (vigente) setEquipos(lista);
      },
      (motivo: unknown) => {
        if (vigente) setError(mensajeDe(motivo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [sesion, recargas]);

  async function prestar() {
    setError(null);
    setEnviando(true);
    try {
      await api(sesion, `/api/equipos/${encodeURIComponent(equipo ?? "")}/prestamo`, { metodo: "POST", cuerpo: { persona, devolucion } });
      setEquipo(null);
      setPersona("");
      setDevolucion("");
    } catch (motivo: unknown) {
      // Si falla, se conserva lo escrito para corregirlo.
      setError(mensajeDe(motivo));
    } finally {
      setEnviando(false);
      setRecargas((n) => n + 1);
    }
  }

  async function devolver(id: string) {
    setError(null);
    setEnviando(true);
    try {
      await api(sesion, `/api/equipos/${encodeURIComponent(id)}/devolucion`, { metodo: "POST" });
    } catch (motivo: unknown) {
      setError(mensajeDe(motivo));
    } finally {
      setEnviando(false);
      setRecargas((n) => n + 1);
    }
  }

  const sinPrestar = (equipos ?? []).filter((e) => !e.prestado);

  return (
    <section aria-labelledby="prestamos-equipos">
      <h2 id="prestamos-equipos">Equipos de la oficina</h2>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {equipos && (
        <Tabla
          etiqueta="Equipos de la oficina"
          operacion="prestamos.listarEquipos"
          vacia={SIN_EQUIPOS}
          columnas={[
            { id: "nombre", titulo: "Equipo" },
            { id: "estado", titulo: "Estado" },
            { id: "persona", titulo: "Persona" },
            { id: "devolucion", titulo: "Devolución" },
            { id: "accion", titulo: "Acción" },
          ]}
          filas={equipos.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            estado: <EtiquetaEstado texto={e.prestado ? "Prestado" : "Sin prestar"} tono={e.prestado ? "error" : "exito"} />,
            persona: e.prestado ? e.persona : "",
            devolucion: e.prestado ? comoFecha(e.devolucion) : "",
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
          }))}
        />
      )}
      {equipos && equipos.length > 0 && (
        <Formulario
          etiqueta="Prestar un equipo"
          operacion="prestamos.prestarEquipo"
          alEnviar={() => {
            void prestar();
          }}
        >
          <Selector
            etiqueta="Equipo"
            nombre="id"
            opciones={sinPrestar.map((e) => ({ id: e.id, texto: e.nombre }))}
            valor={equipo}
            alCambiar={setEquipo}
            textoVacio="Elige un equipo sin prestar"
          />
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
