# 0002. Un equipo tiene como mucho un préstamo activo

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** prestamos

## Contexto

Un equipo prestado no se puede prestar otra vez, y uno sin prestar no se puede devolver. Comprobarlo antes de escribir no basta: dos personas, o una persona y el inventario de IT, pueden prestar el mismo equipo a la vez.

## Opciones

1. **Un documento por equipo prestado.** Su id es el del equipo. Prestar lo crea en una transacción si no existe; devolver lo borra en una transacción si existe.
2. **Estado en el documento del equipo.** Una transacción lee y cambia el estado del equipo. Los datos del equipo son de otro contexto, y la constitución no permite transacciones que crucen contextos.

## Decisión

La opción 1. Cumple la regla dentro de un solo contexto y guarda justo lo que hace falta: el préstamo en curso. La decisión la ha tomado el arquitecto, sin intervención de una persona.

## Consecuencias

- Al devolver un equipo se borra su préstamo: no queda historial. Guardarlo sería otra colección y otra decisión.
- Los tests prueban dos préstamos a la vez del mismo equipo (uno recibe 201 y el otro 409) y dos devoluciones a la vez (una recibe 200 y la otra 409).
- La existencia del equipo se comprueba antes de la transacción, en el contexto `equipos`. Es seguro porque los equipos no se dan de baja.
