# 0003. Los contratos copian la API fijada por el cliente

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** equipos y prestamos

## Contexto

El inventario de IT se va a conectar a la aplicación y su API está fijada en la petición: rutas, campos, códigos y mensajes. Difiere de las convenciones de la especificación, que ponen las rutas bajo `/api/<contexto>/` y los errores en `application/problem+json` (RFC 9457).

## Opciones

1. **Una sola API, la del cliente.** Las pantallas y el inventario usan las mismas rutas.
2. **Dos API.** Una con las convenciones para las pantallas y otra con la del cliente para el inventario.

## Decisión

La opción 1. El cliente pide que la API sea exactamente esa, y una segunda API duplicaría las reglas y los tests sin dar nada a nadie. La decisión de construir una sola la ha tomado el arquitecto, sin intervención de una persona.

Cada operación va al contexto que puede responderla:

- `POST /api/equipos`, a `equipos`.
- `GET /api/equipos`, `POST /api/equipos/{id}/prestamo` y `POST /api/equipos/{id}/devolucion`, a `prestamos`. La consulta incluye la persona y la fecha del préstamo, y `prestamos` ya depende de `equipos`; al revés habría un ciclo.

## Consecuencias

- La ruta `/api/equipos` está repartida entre dos contratos, con un método en cada uno.
- Los errores son `{"error": "<mensaje>"}` en `application/json`, con el mensaje literal del cliente.
- Cualquier cambio de ruta, campo, código o mensaje rompe el inventario de IT: es una tarea propia, en serie y con su ADR.
