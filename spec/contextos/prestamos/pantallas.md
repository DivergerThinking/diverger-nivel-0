# Pantallas del contexto «Préstamos»

## Equipos y préstamos

- **Id:** `prestamos-equipos`
- **Quién la ve:** cualquier persona con la sesión iniciada.
- **Historias:** HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02
- **Operaciones:** `prestamos.listarEquipos` (`GET /api/equipos`): HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02; `prestamos.prestarEquipo` (`POST /api/equipos/{id}/prestamo`): HU-PRE-01; `prestamos.devolverEquipo` (`POST /api/equipos/{id}/devolucion`): HU-PRE-02
- **Qué enseña:** la lista de equipos con su `nombre` y si está `prestado`; los prestados, con la `persona` y la fecha de `devolucion`.
- **Qué hace la persona:** en un equipo libre, escribe la `persona` y la fecha de `devolucion` y lo presta; en uno prestado, apunta su devolución. Si falla, ve el mensaje del contrato: «Faltan la persona o la fecha de devolución», «La fecha de devolución no es válida», «No existe el equipo», «El equipo ya está prestado» o «El equipo no está prestado».
