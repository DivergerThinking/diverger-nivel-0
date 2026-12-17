# Pantallas del contexto «Equipos»

## Alta de equipos

- **Id:** `equipos-alta`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-EQU-01
- **Operaciones:** `equipos.crearEquipo` (`POST /api/equipos`): HU-EQU-01
- **Qué enseña:** un formulario con el nombre del equipo (`nombre`) y, después de cada alta, el nombre del equipo creado y que no está prestado.
- **Qué hace la persona:** escribe el nombre y lo da de alta. Si falla, ve el mensaje de la API tal cual: «Falta el nombre del equipo» o «Ya hay un equipo con ese nombre». El formulario se puede enviar con el nombre vacío, para que se vea ese mensaje.
