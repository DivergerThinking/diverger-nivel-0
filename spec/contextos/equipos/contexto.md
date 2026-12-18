# Contexto «Equipos»

## Propósito

Guarda los equipos de la oficina que IT puede prestar. Da de alta cada equipo con un nombre que no se repite y ofrece a los demás contextos saber qué equipos existen.

## Modelo

- **Equipo** (agregado): `id` (el nombre normalizado), `nombre` tal como lo escribió IT.
- **Nombre normalizado** (objeto valor): el nombre sin espacios en los extremos y en minúsculas.

## Invariantes

- Un equipo tiene un nombre no vacío; si falta o está vacío, el alta responde 400 con «Falta el nombre del equipo».
- No hay dos equipos con el mismo nombre normalizado; el segundo alta responde 409 con «Ya hay un equipo con ese nombre» (concurrencia, [ADR 0003](../../../docs/adr/0003-nombre-de-equipo-unico.md)).
- Un equipo recién dado de alta no está prestado.

## Persistencia

Colección `equipos`, escrita solo por este contexto, a través del puerto de persistencia. El id de cada documento es el nombre normalizado y se crea solo si no existe.

## Dependencias

Ninguna.

## Decisiones

- [ADR 0001](../../../docs/adr/0001-api-fijada-por-el-cliente.md): la ruta y los errores siguen la API fijada por el cliente.
- [ADR 0003](../../../docs/adr/0003-nombre-de-equipo-unico.md): el nombre de un equipo es único.
