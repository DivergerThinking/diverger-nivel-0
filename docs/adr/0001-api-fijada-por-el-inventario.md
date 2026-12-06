# 0001. Los contratos siguen la API fijada por el cliente

- **Estado:** Propuesto
- **Fecha:** 06/12/2026
- **Contexto delimitado:** equipos, prestamos

## Contexto

El inventario de IT se conecta a la aplicación y el cliente ha fijado la API exacta: rutas bajo `/api/equipos`, cuerpos y códigos concretos, y errores como `{"error": "<mensaje>"}` con mensajes literales. Las convenciones del formato de `spec/` piden rutas bajo `/api/<id>/` y errores RFC 9457.

## Opciones

1. **Seguir la API del cliente al pie de la letra.** Rutas, campos, códigos y mensajes tal cual, por encima de las convenciones.
2. **Seguir las convenciones y añadir una capa de adaptación** para el inventario.

## Decisión

Opción 1. El inventario depende de esa API exacta y el riesgo declarado es que deje de funcionar si cambia; una capa de adaptación duplica rutas sin aportar valor.

## Consecuencias

- Las rutas de `prestamos` cuelgan de `/api/equipos/...`, no de `/api/prestamos/`.
- Los errores usan `application/json` con la propiedad `error`, no `application/problem+json`.
- Cualquier cambio de estas rutas es incompatible para el inventario: es una tarea propia, en serie y con ADR.
