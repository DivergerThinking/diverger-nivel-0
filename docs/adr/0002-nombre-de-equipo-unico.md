# 0002. Un nombre de equipo no se repite

- **Estado:** Propuesto
- **Fecha:** 06/12/2026
- **Contexto delimitado:** equipos

## Contexto

Dos equipos no pueden tener el mismo nombre, sin distinguir mayúsculas ni espacios al principio o al final. Comprobarlo antes de escribir no basta: dos altas a la vez con « portátil 07 » y «Portátil 07» pasarían las dos.

## Opciones

1. **Documento de reserva por nombre normalizado.** Un documento en `nombresEquipo` cuyo id es el nombre normalizado (sin espacios en los extremos y en minúsculas), creado en la misma transacción que el equipo y solo si no existe.
2. **Consulta previa dentro de una transacción** sobre la colección de equipos filtrando por el nombre normalizado.

## Decisión

Opción 1: la creación condicionada de un documento con id fijo es atómica en Firestore y no depende de índices ni de consultas dentro de transacciones.

## Consecuencias

- El contexto escribe dos colecciones propias, `equipos` y `nombresEquipo`, en una transacción.
- Si el documento ya existe, la respuesta es 409 «Ya hay un equipo con ese nombre».
