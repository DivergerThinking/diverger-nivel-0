# 0004. Un equipo tiene como mucho un préstamo activo

- **Estado:** Propuesto
- **Fecha:** 29/11/2026
- **Contexto delimitado:** equipos

## Contexto

Un equipo prestado no se puede prestar otra vez, y solo se apunta la devolución de un equipo prestado. Comprobar el estado antes de escribir no basta: dos préstamos a la vez del mismo equipo verían los dos que está libre.

## Opciones

1. **Transacción sobre el documento del equipo.** El préstamo y la devolución leen el equipo y escriben su estado (`prestado`, `persona`, `devolucion`) en la misma transacción. Si otra petición cambia el equipo entre tanto, la transacción se repite y ve el estado nuevo.
2. **Un documento de préstamo activo por equipo.** Una colección aparte cuyo id es el del equipo, que solo se crea si no existe y se borra al devolver. También garantiza la regla, pero la lista de equipos tendría que leer dos colecciones.

## Decisión

La opción 1. El préstamo es estado del equipo (ADR 0002), así que una transacción sobre un solo documento basta y la lista se lee de una sola colección.

## Consecuencias

- El préstamo y la devolución usan `transaccion` de `lib/datos.ts`: primero la lectura del equipo y después su escritura.
- Hay un test con dos préstamos a la vez del mismo equipo: uno responde 201 y el otro 409 «El equipo ya está prestado».
- No hay transacciones entre contextos: todo ocurre en `equipos_equipos`.
