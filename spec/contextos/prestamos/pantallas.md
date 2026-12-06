# Pantallas del contexto «Préstamos»

## Lista de equipos

- **Id:** `prestamos-lista`
- **Quién la ve:** cualquiera con la sesión iniciada con Google; sin sesión se pide iniciarla («Inicia sesión con Google.»).
- **Historias:** HU-API-01, HU-EQU-02, HU-PRE-02
- **Operaciones:** `prestamos.listarEquipos` (`GET /api/equipos`), `prestamos.devolverEquipo` (`POST /api/equipos/{id}/devolucion`)
- **Qué enseña:** cada equipo con su `nombre` y si está prestado; los prestados, con la `persona` y la fecha de `devolucion`.
- **Qué hace la persona:** inicia sesión con Google, consulta la lista y apunta la devolución de un equipo prestado; si no está prestado ve «El equipo no está prestado» y si ya no existe, «No existe el equipo».

## Prestar un equipo

- **Id:** `prestamos-prestar`
- **Quién la ve:** cualquiera con la sesión iniciada.
- **Historias:** HU-PRE-01
- **Operaciones:** `prestamos.listarEquipos` (`GET /api/equipos`), `prestamos.prestarEquipo` (`POST /api/equipos/{id}/prestamo`)
- **Qué enseña:** el equipo libre elegido en la lista, con campos para la `persona` y la fecha de `devolucion`.
- **Qué hace la persona:** escribe la persona y la fecha y guarda el préstamo, en menos de un minuto desde la lista; si falta un dato ve «Faltan la persona o la fecha de devolución», si la fecha no existe «La fecha de devolución no es válida», si ya está prestado «El equipo ya está prestado» y si no existe «No existe el equipo».
