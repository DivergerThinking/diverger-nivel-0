# Equipos

## Propósito

Guarda los equipos de la oficina que IT puede prestar y garantiza que cada uno tiene un nombre propio. Da a otros contextos la lista de equipos y cada equipo por su id.

## Modelo

- **Equipo** (agregado): un id, que es un UUID y no cambia, y un nombre.
- **Nombre normalizado** (objeto de valor): el nombre en minúsculas y sin espacios al principio ni al final.
- **Reserva de nombre** (entidad): el nombre normalizado y el id del equipo que lo usa.

## Invariantes

- Un equipo siempre tiene nombre. Si falta el cuerpo de la petición o el nombre, o si el nombre no es un texto, está vacío o solo tiene espacios, la respuesta es 400 con «Falta el nombre del equipo» y no se guarda nada.
- No hay dos equipos con el mismo nombre normalizado (concurrencia, [ADR 0001](../../../docs/adr/0001-nombre-de-equipo-unico.md)). Si ya existe, la respuesta es 409 con «Ya hay un equipo con ese nombre» y no se guarda nada.
- Un equipo recién dado de alta está sin prestar: la respuesta lleva `prestado: false`.
- Solo se da de alta un equipo con una sesión válida, de una persona o de una cuenta de servicio. Sin ella, la respuesta es 401 con «Inicia sesión con Google.» y no se guarda nada. Lo comprueba la plantilla en `app/server.ts`.

## Persistencia

Colecciones de Firestore, a través del puerto `lib/datos.ts`. Solo escribe en ellas este contexto:

- `equipos_equipos`: un documento por equipo, con su id y su nombre sin espacios al principio ni al final. Su id es el del equipo.
- `equipos_nombres`: un documento por nombre en uso, con el id del equipo. Su id es el SHA-256 en hexadecimal del nombre normalizado.

El alta es una transacción: lee la reserva del nombre y, si no existe, guarda la reserva y el equipo.

Al buscar un equipo por su id, primero se comprueba que el id tiene forma de UUID. Si no la tiene, el equipo no existe y no se consulta la base.

## Dependencias

Ninguna.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-nombre-de-equipo-unico.md): no hay dos equipos con el mismo nombre.
- [ADR 0003](../../../docs/adr/0003-api-fijada-por-el-cliente.md): el contrato copia la API fijada por el cliente.
