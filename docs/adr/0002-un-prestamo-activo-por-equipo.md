# 0002. Un equipo tiene como mucho un préstamo activo

- **Estado:** Propuesto
- **Fecha:** 18/12/2026
- **Contexto delimitado:** prestamos

## Contexto

Un equipo prestado no se puede prestar otra vez hasta que se devuelve («El equipo ya está prestado»). Comprobarlo antes de escribir no basta: dos peticiones a la vez podrían crear dos préstamos.

## Opciones

1. **Documento del préstamo activo con el id del equipo.** El préstamo activo se guarda en la colección `prestamos` con el id del equipo como id del documento, y se crea solo si no existe; la devolución lo borra.
2. **Transacción de Firestore.** Lee el estado del equipo y crea el préstamo en la misma transacción.

## Decisión

La opción 1: la creación condicional de un documento es atómica sin transacciones y deja en un solo sitio el estado de préstamo de cada equipo, lo que también simplifica el listado.

## Consecuencias

El puerto de persistencia tiene que ofrecer «crear si no existe». No hay historial de préstamos, que tampoco se pide. Los tests cubren dos préstamos simultáneos del mismo equipo.
