# Pantallas del contexto «Préstamos»

## Equipos

- **Id:** `prestamos-equipos`
- **Quién la ve:** cualquier persona con la sesión iniciada, sin ninguna comprobación (`visible` no se define): así es la pantalla que se abre al entrar. Sin sesión, la aplicación enseña «Inicia sesión con Google.» y ningún equipo.
- **Historias:** HU-ACC-01, HU-ACC-03, HU-EQU-02, HU-PRE-01, HU-PRE-02, HU-PRE-03, HU-PRE-04
- **Operaciones:** `prestamos.listarEquipos` (`GET /api/equipos`): HU-ACC-01, HU-ACC-03, HU-EQU-02, HU-PRE-01, HU-PRE-02, HU-PRE-03, HU-PRE-04; `prestamos.prestarEquipo` (`POST /api/equipos/{id}/prestamo`): HU-PRE-01, HU-PRE-04; `prestamos.devolverEquipo` (`POST /api/equipos/{id}/devolucion`): HU-PRE-02
- **Qué enseña:** la lista de equipos: el `nombre`, el estado «Sin prestar» o «Prestado» según `prestado` y, solo en los prestados, la `persona` y la fecha de `devolucion` como DD/MM/AAAA. Sin equipos, enseña «Todavía no hay equipos. Da de alta el primero en “Alta de equipos”.», que es la otra entrada del menú. En la misma pantalla está el formulario del préstamo.
- **Qué hace la persona:** presta un equipo sin prestar: lo elige (`id`), escribe la persona (`persona`) y pone la fecha (`devolucion`) en un campo de fecha. El formulario se puede enviar incompleto, para que se vea el mensaje de la API, y si falla conserva lo escrito para corregirlo. También apunta la devolución de un equipo prestado con un botón en su fila. Después de cada acción, también si falla, la lista se vuelve a pedir. Si falla, ve el mensaje de la API tal cual: «Faltan la persona o la fecha de devolución», «La fecha de devolución no es válida», «No existe el equipo», «El equipo ya está prestado», «El equipo no está prestado» o «Inicia sesión con Google.».
