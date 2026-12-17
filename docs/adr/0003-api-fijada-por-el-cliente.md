# 0003. Los contratos copian la API fijada por el cliente

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** equipos y prestamos

## Contexto

El inventario de IT se conecta a la aplicación con una API que el cliente fija con sus rutas, campos, códigos y mensajes. Las convenciones de la especificación piden otra cosa: rutas bajo `/api/<contexto>/` y errores RFC 9457.

## Opciones

1. **Copiar la API del cliente en los contratos** y usarla también en las pantallas.
2. **Seguir las convenciones y añadir un adaptador** con las rutas del cliente para el inventario.

## Decisión

La opción 1. Hay una sola API que mantener y probar, y las pantallas y el inventario cumplen las mismas reglas.

Cada operación va al contexto que tiene sus datos, aunque todas las rutas empiecen por `/api/equipos`:

- `equipos`: `POST /api/equipos`.
- `prestamos`: `GET /api/equipos`, `POST /api/equipos/{id}/prestamo` y `POST /api/equipos/{id}/devolucion`. La lista está aquí porque dice a quién está prestado cada equipo, y `equipos` no puede depender de `prestamos` sin crear un ciclo.

## Consecuencias

- Los errores son `{"error": "<mensaje>"}` en `application/json`, con el mensaje exacto del cliente.
- Dos contextos registran rutas con el mismo prefijo. No chocan, porque el método o la ruta son distintos.
- Cambiar una ruta, un campo, un código o un mensaje rompe el inventario de IT: es una tarea propia, en serie y con su ADR.
- La opción 2 cumple las convenciones, pero duplica rutas, contratos y tests.
