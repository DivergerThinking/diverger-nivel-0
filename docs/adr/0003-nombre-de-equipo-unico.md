# 0003. Un nombre de equipo no se repite

- **Estado:** Propuesto
- **Fecha:** 29/11/2026
- **Contexto delimitado:** equipos

## Contexto

No puede haber dos equipos con el mismo nombre, y dos nombres son el mismo si solo se diferencian en mayúsculas o en espacios al principio o al final. Comprobarlo antes de guardar no basta: dos altas a la vez con el mismo nombre pasarían las dos la comprobación.

## Opciones

1. **Un documento por nombre normalizado.** El alta es una transacción que lee el documento de la colección `equipos_nombres` cuyo id es el nombre normalizado y, si no existe, lo crea junto con el equipo. Dos altas a la vez leen el mismo documento, así que una se repite y encuentra el nombre ocupado.
2. **Listar y comparar.** Leer todos los equipos, comparar los nombres normalizados y guardar. Es más simple, pero no garantiza la regla con dos peticiones a la vez.
3. **El nombre normalizado como id del equipo.** Garantiza la regla, pero ata el id que usa el inventario al nombre.

## Decisión

La opción 1. Garantiza la regla con el puerto de persistencia (`transaccion` de `lib/datos.ts`) y deja el id del equipo como un texto que genera la aplicación.

## Consecuencias

- El nombre normalizado es el nombre sin espacios al principio ni al final y en minúsculas; como id de documento se codifica para que no lleve «/».
- La transacción hace primero la lectura y después las dos escrituras, como pide el puerto.
- El equipo guarda el nombre sin los espacios de los extremos y con sus mayúsculas.
- Hay un test con dos altas a la vez del mismo nombre: una responde 201 y la otra 409 «Ya hay un equipo con ese nombre».
