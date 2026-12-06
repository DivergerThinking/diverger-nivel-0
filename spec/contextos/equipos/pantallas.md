# Pantallas del contexto «Equipos»

## Alta de equipo

- **Id:** `equipos-alta`
- **Quién la ve:** cualquiera con la sesión iniciada.
- **Historias:** HU-EQU-01
- **Operaciones:** `equipos.crearEquipo` (`POST /api/equipos`)
- **Qué enseña:** un campo para el nombre del equipo y, tras el alta, el equipo creado con su `nombre` y como no prestado.
- **Qué hace la persona:** escribe el nombre y lo da de alta; si falta ve «Falta el nombre del equipo» y si se repite ve «Ya hay un equipo con ese nombre».
