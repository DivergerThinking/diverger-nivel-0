# Contexto «Equipos»

## Propósito

Lleva la lista de los equipos de la oficina y el préstamo de cada uno: el técnico de IT da de alta equipos, apunta a quién presta cada uno y hasta cuándo, y apunta su devolución. El inventario de IT hace lo mismo con la API fijada por el cliente.

## Modelo

- **Equipo** (agregado): `id` (texto que genera la aplicación), nombre y prestado. Mientras está prestado tiene además su préstamo.
- **Préstamo** (objeto de valor del equipo): persona y fecha de devolución. No tiene id ni historial: al apuntar la devolución desaparece.
- **Nombre normalizado** (objeto de valor): el nombre en minúsculas y sin espacios al principio ni al final; sirve para saber si dos nombres son el mismo.
- **Fecha de devolución** (objeto de valor): texto `AAAA-MM-DD` de un día que existe.

## Invariantes

- Un equipo tiene siempre un nombre que no está vacío; sin él, el alta responde 400 «Falta el nombre del equipo».
- No hay dos equipos con el mismo nombre normalizado; el segundo recibe 409 «Ya hay un equipo con ese nombre» (concurrencia, [ADR 0003](../../../docs/adr/0003-nombre-de-equipo-unico.md)).
- Un equipo recién dado de alta no está prestado.
- Un préstamo tiene persona y fecha de devolución; si falta una, responde 400 «Faltan la persona o la fecha de devolución».
- La fecha de devolución es un texto `AAAA-MM-DD` de un día que existe, y puede ser un día pasado; si no, responde 400 «La fecha de devolución no es válida». Se guarda y se devuelve tal como llega.
- Un equipo tiene como mucho un préstamo: prestar un equipo prestado responde 409 «El equipo ya está prestado» (concurrencia, [ADR 0004](../../../docs/adr/0004-un-prestamo-activo-por-equipo.md)).
- Solo se apunta la devolución de un equipo prestado; si no lo está, responde 409 «El equipo no está prestado» (concurrencia, [ADR 0004](../../../docs/adr/0004-un-prestamo-activo-por-equipo.md)).
- Prestar o devolver un equipo que no existe responde 404 «No existe el equipo».
- Un equipo que no está prestado no tiene persona ni fecha de devolución.
- Todas las rutas necesitan haber iniciado sesión: sin un token válido responden 401 «Inicia sesión con Google.». Lo comprueba el servidor de la plantilla antes de llegar al contexto.
- Los errores son `{"error": "<mensaje>"}` con el mensaje exacto del contrato, también los de validación de la entrada.

## Persistencia

A través del puerto de persistencia de la plantilla (`lib/datos.ts`), nunca con el cliente de Firestore:

- `equipos_equipos`: un documento por equipo, con su id, nombre, prestado y, si está prestado, persona y fecha de devolución.
- `equipos_nombres`: un documento por nombre normalizado, con el id de su equipo.

Transacciones, todas dentro de este contexto y con las lecturas antes que las escrituras:

- Alta: lee el documento del nombre normalizado y, si no existe, guarda el nombre y el equipo.
- Préstamo: lee el equipo y, si existe y no está prestado, guarda su préstamo.
- Devolución: lee el equipo y, si existe y está prestado, lo guarda sin préstamo.

## Dependencias

Ninguna.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-api-fijada-por-el-cliente.md): el contrato sigue la API fijada por el cliente.
- [ADR 0002](../../../docs/adr/0002-un-solo-contexto-equipos.md): un solo contexto, con el préstamo como estado del equipo.
- [ADR 0003](../../../docs/adr/0003-nombre-de-equipo-unico.md): un nombre de equipo no se repite.
- [ADR 0004](../../../docs/adr/0004-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo.
