// Pantallas del contexto «equipos» (ADR 0053 del harness): las que describe spec/contextos/equipos/pantallas.md.
import type { Pantalla } from "../pantallas.js";
import { ListaEquipos } from "./ListaEquipos.js";

export const pantallas: Pantalla[] = [{ id: "equipos-lista", titulo: "Equipos", Componente: ListaEquipos }];
