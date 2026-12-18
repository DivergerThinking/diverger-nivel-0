# Contexto «Préstamos»

## Propósito

Apunta a quién se presta cada equipo y hasta cuándo, y su devolución. Ofrece la lista de equipos con su estado de préstamo, la que usan IT y el inventario de IT.

## Modelo

- **Préstamo** (agregado): el `id` del equipo prestado, la `persona` y la `devolucion` (fecha AAAA-MM-DD).
- **Fecha de devolución** (objeto valor): texto AAAA-MM-DD que es una fecha que existe; se acepta una fecha pasada y se devuelve igual que llegó.
- **Equipo con su estado** (vista): `id`, `nombre` y `prestado`; si está prestado, también `persona` y `devolucion`.

## Invariantes

- Un préstamo tiene persona y fecha de devolución; si falta alguna, responde 400 con «Faltan la persona o la fecha de devolución».
- La fecha de devolución es una fecha que existe («2026-02-30» no vale); si no, responde 400 con «La fecha de devolución no es válida». Una fecha pasada se acepta.
- Solo se presta o se devuelve un equipo que existe; si no, responde 404 con «No existe el equipo».
- Un equipo tiene como mucho un préstamo activo; prestar uno prestado responde 409 con «El equipo ya está prestado» (concurrencia, [ADR 0002](../../../docs/adr/0002-un-prestamo-activo-por-equipo.md)).
- Solo se devuelve un equipo prestado; si no, responde 409 con «El equipo no está prestado».

## Persistencia

Colección `prestamos`, escrita solo por este contexto, a través del puerto de persistencia: un documento por préstamo activo, con el id del equipo, creado solo si no existe y borrado en la devolución.

## Dependencias

- `equipos`: `listarEquipos`, `obtenerEquipo`. Para saber si un equipo existe, leer su nombre y componer la lista de equipos con su estado.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-api-fijada-por-el-cliente.md): las rutas y los errores siguen la API fijada por el cliente.
- [ADR 0002](../../../docs/adr/0002-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo.
