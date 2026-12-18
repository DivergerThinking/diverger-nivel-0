# 0001. Los contratos siguen la API fijada por el cliente

- **Estado:** Propuesto
- **Fecha:** 18/12/2026
- **Contexto delimitado:** equipos, prestamos

## Contexto

El inventario de IT se conecta a la aplicación y el cliente ha fijado la API exactamente: rutas bajo `/api/equipos`, errores como `{"error": "<mensaje>"}` en `application/json` y mensajes concretos. Las convenciones del formato de la especificación ponen las rutas bajo `/api/<contexto>/` y los errores en RFC 9457.

## Opciones

1. **Copiar la API del cliente tal cual.** Rutas, campos, códigos y mensajes como en el anexo de la petición, por encima de las convenciones.
2. **Seguir las convenciones y añadir una capa de traducción.** Rutas propias por contexto y un adaptador que publique las del cliente.

## Decisión

La opción 1: el cliente exige que la API sea exactamente esa y una capa de traducción sería una pieza más sin valor. Cada operación va al contexto dueño de sus datos; solo las rutas, campos, códigos y errores son del cliente.

## Consecuencias

Los contratos no usan el prefijo `/api/<contexto>/` ni `application/problem+json`. Cualquier cambio de esta API rompe el inventario: es un cambio de contrato incompatible, con su propio ADR y acordado con el cliente.
