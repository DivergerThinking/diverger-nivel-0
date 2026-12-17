# Pantallas del contexto «Préstamos»

## Equipos y préstamos

- **Id:** `prestamos-equipos`
- **Quién la ve:** cualquier persona con la sesión iniciada. Sin sesión, o si Google no da el correo por verificado, la aplicación enseña «Inicia sesión con Google.» y ningún equipo.
- **Historias:** HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02
- **Operaciones:** `prestamos.listarEquipos` (`GET /api/equipos`): HU-ACC-01, HU-EQU-02, HU-PRE-01, HU-PRE-02; `prestamos.prestarEquipo` (`POST /api/equipos/{id}/prestamo`): HU-PRE-01; `prestamos.devolverEquipo` (`POST /api/equipos/{id}/devolucion`): HU-PRE-02
- **Qué enseña:** la lista de equipos con su `nombre`, si está `prestado` y, solo entonces, la `persona` y la fecha de `devolucion`. Sin equipos, la lista vacía. En la misma pantalla, el formulario del préstamo.
- **Qué hace la persona:** presta un equipo eligiéndolo (`id`) y escribiendo la persona (`persona`) y la fecha (`devolucion`), y apunta la devolución de un equipo prestado. La fecha es un campo de texto `AAAA-MM-DD`, para que una fecha que no existe llegue a la API y se vea su mensaje. Después de cada acción, la lista se actualiza. Si falla, ve el mensaje de la API tal cual: «Faltan la persona o la fecha de devolución», «La fecha de devolución no es válida», «No existe el equipo», «El equipo ya está prestado» o «El equipo no está prestado».
