# Contexto «Equipos»

## Propósito

Mantiene el registro de los equipos de la oficina que se pueden prestar. Da de alta cada equipo con un nombre que no se repite.

## Modelo

- **Equipo** (agregado): `id`, `nombre` y el nombre normalizado.
- **Nombre normalizado** (objeto valor): el nombre sin espacios al principio ni al final y en minúsculas.

## Invariantes

- Un equipo siempre tiene un nombre no vacío; si falta o está vacío, el alta responde 400 «Falta el nombre del equipo».
- Dos equipos no comparten nombre normalizado; si se repite, el alta responde 409 «Ya hay un equipo con ese nombre» (concurrencia, [ADR 0002](../../../docs/adr/0002-nombre-de-equipo-unico.md)).
- Un equipo recién dado de alta no está prestado.
- Toda operación exige un token de identidad de Google válido; sin él responde 401 «Inicia sesión con Google.».

## Persistencia

- `equipos/{id}`: el equipo.
- `nombresEquipo/{nombreNormalizado}`: reserva del nombre, creada en la misma transacción que el equipo.

Solo este contexto escribe en estas colecciones.

## Dependencias

Ninguna.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-api-fijada-por-el-inventario.md): las rutas y los errores siguen la API fijada por el cliente.
- [ADR 0002](../../../docs/adr/0002-nombre-de-equipo-unico.md): unicidad del nombre con un documento por nombre normalizado.
