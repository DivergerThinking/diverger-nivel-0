# Pantallas del contexto «Equipos»

## Alta de equipos

- **Id:** `equipos-alta`
- **Quién la ve:** cualquier persona con la sesión iniciada, cuando responde `prestamos.listarEquipos` (`visible: siPuedeLlamar("/api/equipos")`). No distingue ningún rol: esa espera hace que, al entrar, la aplicación abra primero la lista de equipos (`prestamos-equipos`) y no el alta.
- **Historias:** HU-EQU-01
- **Operaciones:** `equipos.crearEquipo` (`POST /api/equipos`): HU-EQU-01; `prestamos.listarEquipos` (`GET /api/equipos`): HU-EQU-01
- **Qué enseña:** un formulario con el nombre del equipo (`nombre`) y, después de cada alta, el `nombre` del equipo creado con el estado «Sin prestar».
- **Qué hace la persona:** escribe el nombre y da de alta el equipo. El formulario se puede enviar con el nombre vacío, para que se vea el mensaje de la API. Si falla, ve ese mensaje tal cual: «Falta el nombre del equipo» o «Ya hay un equipo con ese nombre».
