# 0001. Los contratos siguen la API fijada por el cliente

- **Estado:** Propuesto
- **Fecha:** 29/11/2026
- **Contexto delimitado:** equipos

## Contexto

El inventario de IT se va a conectar a la aplicación y el cliente ha fijado la API en el anexo de su petición: rutas, campos, códigos y mensajes de error exactos. Las convenciones del formato de `spec/` piden otra cosa: rutas bajo `/api/<id>/` y errores RFC 9457 (`application/problem+json`).

## Opciones

1. **Seguir la API del cliente tal cual.** Las rutas son `/api/equipos`, `/api/equipos/{id}/prestamo` y `/api/equipos/{id}/devolucion`, y los errores son `{"error": "<mensaje>"}` en `application/json`, con sus mensajes carácter por carácter.
2. **Seguir las convenciones del formato.** Rutas con prefijo del contexto y errores RFC 9457, y pedir al inventario que se adapte.

## Decisión

La opción 1. El cliente dice que la API «tiene que ser exactamente esta» y el riesgo que nombra es que el inventario deje de funcionar si la API cambia. La plantilla ya responde los errores como `{"error": "<mensaje>"}`.

## Consecuencias

- El contrato de `equipos` no lleva prefijo de contexto propio ni errores RFC 9457.
- Los mensajes de error se copian del anexo y los tests los comparan enteros.
- Lo que el anexo no fija sigue las convenciones y queda como supuesto en `spec/arquitectura.md`.
- Cambiar una ruta, un campo, un código o un mensaje es un cambio de contrato incompatible: tarea propia, en serie y con ADR.
