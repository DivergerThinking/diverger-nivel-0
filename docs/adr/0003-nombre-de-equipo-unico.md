# 0003. El nombre de un equipo es único

- **Estado:** Propuesto
- **Fecha:** 18/12/2026
- **Contexto delimitado:** equipos

## Contexto

Dos equipos no pueden tener el mismo nombre, sin distinguir mayúsculas ni espacios al principio o al final («Ya hay un equipo con ese nombre»). Dos altas a la vez del mismo nombre podrían pasar la comprobación las dos.

## Opciones

1. **Documento por nombre normalizado.** Se guarda el equipo con un id derivado de su nombre normalizado (sin espacios en los extremos y en minúsculas), creado solo si no existe.
2. **Transacción de Firestore.** Busca el nombre normalizado y crea el equipo en la misma transacción.

## Decisión

La opción 1: la creación condicional es atómica y no necesita consultas dentro de una transacción. El id del equipo sale del nombre normalizado, y la API lo devuelve como `id`.

## Consecuencias

El nombre de un equipo no se puede cambiar sin cambiar su id, y tampoco se pide editarlo. Los tests cubren « portátil 07 » frente a «Portátil 07».
