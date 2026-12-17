# Préstamos

## Propósito

Apunta a quién se presta cada equipo y hasta cuándo, y apunta su devolución. Responde en todo momento qué equipos están prestados, a quién y hasta cuándo.

## Modelo

- **Préstamo** (agregado): el id del equipo, la persona y la fecha de devolución. Existe mientras el equipo no se devuelve.
- **Persona** (objeto de valor): texto libre, no vacío.
- **Fecha de devolución** (objeto de valor): texto `AAAA-MM-DD` de una fecha que existe.
- **Estado del equipo** (vista de lectura): el `id` y el `nombre` del equipo, si está `prestado` y, solo entonces, `persona` y `devolucion`.

## Invariantes

- Un equipo tiene como mucho un préstamo activo (concurrencia, [ADR 0002](../../../docs/adr/0002-un-prestamo-activo-por-equipo.md)). Si ya está prestado, la respuesta es 409 con «El equipo ya está prestado» y el préstamo anterior no cambia.
- Solo se devuelve un equipo prestado (concurrencia, [ADR 0002](../../../docs/adr/0002-un-prestamo-activo-por-equipo.md)). Si no lo está, la respuesta es 409 con «El equipo no está prestado».
- Un préstamo siempre tiene persona y fecha de devolución. Si falta una, la respuesta es 400 con «Faltan la persona o la fecha de devolución».
- La fecha de devolución existe en el calendario: «2026-02-30» no vale. Si no existe, la respuesta es 400 con «La fecha de devolución no es válida». Una fecha pasada se acepta, y la fecha se devuelve igual que se recibe.
- Solo se prestan y se devuelven equipos dados de alta. Si no existe, la respuesta es 404 con «No existe el equipo».
- Un equipo sin prestar no lleva `persona` ni `devolucion`.
- Solo entra quien tiene una sesión válida, de una persona o de una cuenta de servicio: sin ella, la respuesta es 401 con «Inicia sesión con Google.» y no se guarda nada.

## Persistencia

Colección de Firestore, a través del puerto `lib/datos.ts`. Solo escribe en ella este contexto:

- `prestamos_activos`: un documento por equipo prestado, con el id del equipo, la persona y la fecha de devolución. Su id es el del equipo.

Prestar lee el documento y lo crea si no existe; devolver lo lee y lo borra. Cada operación es una transacción. El `id` de la ruta se busca antes con `obtenerEquipo`, y nunca llega a la base sin comprobar que tiene forma de UUID: si no la tiene, el equipo no existe.

## Dependencias

- `equipos`: `listarEquipos`, `obtenerEquipo`. Para enseñar el nombre de todos los equipos y para saber si un equipo existe antes de prestarlo o devolverlo.

## Decisiones

- [ADR 0002](../../../docs/adr/0002-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo.
- [ADR 0003](../../../docs/adr/0003-api-fijada-por-el-cliente.md): el contrato copia la API fijada por el cliente.
