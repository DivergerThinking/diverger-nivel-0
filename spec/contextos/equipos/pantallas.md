# Pantallas del contexto «Equipos»

## Alta de equipos

- **Id:** `equipos-alta`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-EQU-01
- **Operaciones:** `equipos.crearEquipo` (`POST /api/equipos`): HU-EQU-01
- **Qué enseña:** un formulario con el campo `nombre` y, tras el alta, el equipo creado con su `nombre`, no prestado.
- **Qué hace la persona:** escribe el nombre y da de alta el equipo; si falla, ve el mensaje del contrato: «Falta el nombre del equipo» o «Ya hay un equipo con ese nombre».
