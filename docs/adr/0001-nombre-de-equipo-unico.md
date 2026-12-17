# 0001. No hay dos equipos con el mismo nombre

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** equipos

## Contexto

Dos nombres son el mismo si solo se diferencian en mayúsculas o en espacios al principio o al final. Buscar el nombre antes de guardar no basta: dos altas a la vez pueden no encontrarlo y guardar las dos.

El puerto de persistencia (`lib/datos.ts`) ofrece transacciones que leen y escriben documentos por su id, pero no consultas dentro de la transacción.

## Opciones

1. **Documento de reserva del nombre.** Una transacción lee un documento cuyo id sale del nombre normalizado y, si no existe, lo crea junto con el equipo.
2. **El nombre normalizado como id del equipo.** Un solo documento por equipo. El id dependería del nombre, así que cambiar el nombre más adelante cambiaría el id que usa el inventario de IT.

## Decisión

La opción 1. Garantiza la regla con una transacción y deja el id del equipo independiente de su nombre. La decisión la ha tomado el arquitecto, sin intervención de una persona.

El nombre se normaliza quitando los espacios del principio y del final y pasándolo a minúsculas. El id de la reserva es el SHA-256 en hexadecimal del nombre normalizado, porque un nombre puede llevar caracteres que no valen en el id de un documento, como «/».

## Consecuencias

- Cada alta escribe dos documentos en la misma transacción.
- Los tests prueban dos altas a la vez con el mismo nombre: una recibe 201 y la otra 409.
- Si más adelante se renombra o se da de baja un equipo, la misma transacción tendrá que cambiar su reserva.
