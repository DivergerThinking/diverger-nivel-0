# 0002. Un solo contexto, «equipos», con el préstamo como estado del equipo

- **Estado:** Propuesto
- **Fecha:** 29/11/2026
- **Contexto delimitado:** equipos

## Contexto

La aplicación da de alta equipos y apunta sus préstamos y devoluciones. Lo habitual sería separar el inventario (equipos) de lo que les pasa en el tiempo (préstamos). Pero la API fijada por el cliente devuelve el préstamo dentro del equipo: `prestado`, `persona` y `devolucion` son campos del equipo en las cuatro operaciones, y no hay un recurso de préstamo ni un historial.

## Opciones

1. **Un contexto «equipos».** El equipo es el único agregado y el préstamo activo es parte de su estado. Todas las historias escriben el mismo documento.
2. **Dos contextos, «equipos» y «prestamos».** «prestamos» guarda el préstamo activo y depende de «equipos». La lista de equipos necesita los datos de los dos, así que o bien «equipos» depende también de «prestamos» (un ciclo), o bien la lista se sirve desde «prestamos», lejos del alta.

## Decisión

La opción 1. Todas las historias escriben el mismo dato, la regla «un equipo no se presta dos veces» se garantiza con una transacción sobre un solo documento y no hace falta ninguna lectura entre contextos. Dos contextos obligarían a un ciclo o a repartir el recurso `/api/equipos` del cliente entre dos módulos.

## Consecuencias

- Un módulo, `src/equipos`, con un contrato y sus pantallas en `web/equipos`.
- No se guarda el historial de préstamos: al devolver, el equipo pierde la persona y la fecha.
- Si más adelante se pide el historial o las peticiones de los empleados, los préstamos pasan a un contexto propio con otro ADR que sustituya a este.
