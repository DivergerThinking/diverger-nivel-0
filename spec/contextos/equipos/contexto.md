# Equipos

## Propósito

Guarda los equipos de la oficina que IT puede prestar. Da de alta cada equipo con un nombre único y dice a los demás contextos qué equipos existen.

## Modelo

- **Equipo** (agregado): `id`, que genera la aplicación como UUID, y `nombre`.
- **Nombre normalizado** (objeto de valor): el nombre sin espacios al principio ni al final y en minúsculas.
- **Reserva de nombre** (entidad): une un nombre normalizado con el id de su equipo.

## Invariantes

- Un equipo siempre tiene nombre. Si falta, no es un texto o solo tiene espacios, la respuesta es 400 con «Falta el nombre del equipo».
- Dos equipos no tienen el mismo nombre normalizado (concurrencia, [ADR 0001](../../../docs/adr/0001-nombre-de-equipo-unico.md)). Si se repite, la respuesta es 409 con «Ya hay un equipo con ese nombre».
- Un equipo recién dado de alta no está prestado.
- Solo entra quien tiene una sesión válida: sin ella, la respuesta es 401 con «Inicia sesión con Google.» y no se guarda nada.

## Persistencia

Colecciones de Firestore, a través del puerto `lib/datos.ts`. Solo escribe en ellas este contexto:

- `equipos_equipos`: un documento por equipo, con su `id` y su `nombre`.
- `equipos_nombres`: un documento por reserva de nombre, con el id del equipo. Su id es el SHA-256 en hexadecimal del nombre normalizado.

El alta lee la reserva y guarda la reserva y el equipo en una sola transacción.

## Dependencias

Ninguna.

Su `index.ts` exporta para otros contextos las funciones `listarEquipos` (todos los equipos) y `obtenerEquipo` (un equipo por su id, o nada si no existe).

## Decisiones

- [ADR 0001](../../../docs/adr/0001-nombre-de-equipo-unico.md): dos equipos no comparten nombre.
- [ADR 0003](../../../docs/adr/0003-api-fijada-por-el-cliente.md): el contrato copia la API fijada por el cliente.
