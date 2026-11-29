# Pantallas del contexto «Equipos»

## Equipos

- **Id:** `equipos-lista`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-ACC-01, HU-EQU-03, HU-PRE-03
- **Operaciones:** `equipos.listarEquipos` (`GET /api/equipos`), `equipos.devolverEquipo` (`POST /api/equipos/{id}/devolucion`)
- **Qué enseña:** la lista de equipos con su nombre y si está prestado; de los prestados, también la persona y la fecha de devolución. Sin equipos, el texto «Todavía no hay equipos».
- **Qué hace la persona:** apunta la devolución de un equipo prestado, que pasa a no prestado. Si falla, ve el mensaje del contrato: «No existe el equipo» o «El equipo no está prestado».

## Alta de equipo

- **Id:** `equipos-alta`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-EQU-01, HU-EQU-02
- **Operaciones:** `equipos.crearEquipo` (`POST /api/equipos`)
- **Qué enseña:** un formulario con el nombre del equipo y, tras el alta, el equipo creado con su nombre como no prestado.
- **Qué hace la persona:** escribe el nombre y da de alta el equipo. Si falla, ve el mensaje del contrato: «Falta el nombre del equipo» o «Ya hay un equipo con ese nombre».

## Apuntar préstamo

- **Id:** `equipos-prestamo`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-PRE-01, HU-PRE-02
- **Operaciones:** `equipos.listarEquipos` (`GET /api/equipos`), `equipos.prestarEquipo` (`POST /api/equipos/{id}/prestamo`)
- **Qué enseña:** los equipos por su nombre, para elegir uno, y un formulario con la persona y la fecha de devolución; tras apuntarlo, el equipo como prestado con su persona y su fecha de devolución.
- **Qué hace la persona:** elige el equipo, escribe la persona y la fecha de devolución y apunta el préstamo. Si falla, ve el mensaje del contrato: «Faltan la persona o la fecha de devolución», «La fecha de devolución no es válida», «No existe el equipo» o «El equipo ya está prestado».
