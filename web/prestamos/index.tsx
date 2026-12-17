// Pantallas del contexto «prestamos» (ADR 0053 del harness): las que describe spec/contextos/prestamos/pantallas.md.
import type { Pantalla } from "../pantallas.js";
import { Equipos } from "./Equipos.js";

// Sin visible: la ve cualquier persona con la sesión iniciada, y es la que se abre al entrar.
export const pantallas: Pantalla[] = [{ id: "prestamos-equipos", titulo: "Equipos", Componente: Equipos }];
