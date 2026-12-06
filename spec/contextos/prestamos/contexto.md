# Contexto «Préstamos»

## Propósito

Registra a quién se presta cada equipo y hasta cuándo, y cuándo se devuelve. Ofrece la lista de equipos con su estado de préstamo, tanto a las pantallas de IT como al inventario de IT.

## Modelo

- **Préstamo** (agregado): id del equipo, persona y fecha de devolución. Como mucho uno activo por equipo.
- **Fecha de devolución** (objeto valor): texto `AAAA-MM-DD` de una fecha que existe.
- **Vista de equipo**: `id`, `nombre` y prestado, con persona y fecha de devolución cuando está prestado; combina el equipo del contexto «Equipos» con su préstamo activo.

## Invariantes

- Un préstamo exige persona y fecha de devolución; si falta alguna, responde 400 «Faltan la persona o la fecha de devolución».
- La fecha de devolución es una fecha real en formato `AAAA-MM-DD` («2026-02-30» no vale) y se devuelve igual; si no, 400 «La fecha de devolución no es válida». Una fecha pasada se acepta.
- Solo se presta o se devuelve un equipo que existe; si no, 404 «No existe el equipo».
- Un equipo tiene como mucho un préstamo activo: prestar uno prestado responde 409 «El equipo ya está prestado», y devolver uno libre responde 409 «El equipo no está prestado» (concurrencia, [ADR 0003](../../../docs/adr/0003-un-prestamo-activo-por-equipo.md)).
- Toda operación exige un token de identidad de Google con el correo verificado y emitido para el cliente OAuth de la aplicación, de una persona o de una cuenta de servicio; sin él responde 401 «Inicia sesión con Google.».

## Persistencia

- `prestamosActivos/{idEquipo}`: el préstamo activo de cada equipo, creado al prestar y borrado al devolver, en una transacción.

Solo este contexto escribe en esta colección. Los equipos se leen a través del `index.ts` del contexto «Equipos».

## Dependencias

- **equipos**: para comprobar que un equipo existe y para listar los equipos con su nombre.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-api-fijada-por-el-inventario.md): las rutas y los errores siguen la API fijada por el cliente.
- [ADR 0003](../../../docs/adr/0003-un-prestamo-activo-por-equipo.md): un préstamo activo por equipo con un documento de id fijo.
