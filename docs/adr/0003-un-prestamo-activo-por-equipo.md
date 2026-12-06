# 0003. Un equipo tiene como mucho un préstamo activo

- **Estado:** Propuesto
- **Fecha:** 06/12/2026
- **Contexto delimitado:** prestamos

## Contexto

Un equipo prestado no se puede prestar otra vez, y solo se devuelve un equipo prestado. Dos peticiones a la vez (la pantalla y el inventario) podrían prestar el mismo equipo dos veces si solo se comprueba antes de escribir.

## Opciones

1. **ID del préstamo activo.** Un documento en `prestamosActivos` cuyo id es el del equipo, que solo se crea si no existe y se borra al devolver, dentro de una transacción de Firestore.
2. **Transacción sobre una consulta** de préstamos sin devolver del equipo.

## Decisión

Opción 1: el id fijo hace que la creación sea atómica y la lectura del estado de cada equipo sea directa, sin consultas.

## Consecuencias

- Prestar crea `prestamosActivos/{idEquipo}`; si ya existe, 409 «El equipo ya está prestado».
- Devolver borra ese documento en una transacción; si no existe, 409 «El equipo no está prestado».
- La lista de equipos combina los equipos de `equipos` con sus préstamos activos.
