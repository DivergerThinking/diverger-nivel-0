// Pantallas del contexto «equipos» (ADR 0053 del harness): las que describe spec/contextos/equipos/pantallas.md.
import type { Pantalla } from "../pantallas.js";
import { AltaEquipo } from "./AltaEquipo.js";
import { ListaEquipos } from "./ListaEquipos.js";
import { PrestamoEquipo } from "./PrestamoEquipo.js";

export const pantallas: Pantalla[] = [
  { id: "equipos-lista", titulo: "Equipos", Componente: ListaEquipos },
  { id: "equipos-alta", titulo: "Alta de equipo", Componente: AltaEquipo },
  { id: "equipos-prestamo", titulo: "Apuntar préstamo", Componente: PrestamoEquipo },
];
