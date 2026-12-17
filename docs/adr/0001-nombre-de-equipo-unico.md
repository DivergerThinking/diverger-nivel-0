# 0001. Dos equipos no comparten nombre

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** equipos

## Contexto

Dos nombres son el mismo si solo se diferencian en mayúsculas o en espacios al principio o al final. Comprobar la lista antes de guardar no basta: dos altas a la vez del mismo nombre pasarían las dos la comprobación. El puerto de persistencia (`lib/datos.ts`) no permite consultas dentro de una transacción, solo leer documentos por su id.

## Opciones

1. **Documento de reserva del nombre.** Una colección con un documento por nombre, cuyo id sale del nombre normalizado. La transacción lo lee y, si no existe, guarda la reserva y el equipo.
2. **El nombre normalizado como id del equipo.** Un solo documento por equipo, sin colección de reservas.

## Decisión

La opción 1. El id del equipo no depende de su nombre, así que no cambia si algún día se puede corregir el nombre. El id de la reserva es el SHA-256 en hexadecimal del nombre normalizado (sin espacios al principio ni al final y en minúsculas), porque Firestore no admite cualquier texto como id: una barra, por ejemplo, no vale.

## Consecuencias

- El alta lee la reserva y escribe la reserva y el equipo en una sola transacción. Si la reserva existe, responde 409.
- Los tests cubren dos altas a la vez del mismo nombre: una se guarda y la otra recibe el 409.
- Si más adelante se borran o renombran equipos, habrá que liberar su reserva en la misma transacción.
- La opción 2 ahorra una colección, pero ata el id que usa el inventario de IT al nombre.
