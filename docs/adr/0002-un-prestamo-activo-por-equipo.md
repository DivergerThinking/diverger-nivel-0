# 0002. Un equipo tiene como mucho un préstamo activo

- **Estado:** Propuesto
- **Fecha:** 17/12/2026
- **Contexto delimitado:** prestamos

## Contexto

Un equipo prestado no se puede prestar otra vez hasta que se devuelve. IT y el inventario pueden apuntar un préstamo del mismo equipo a la vez, y comprobarlo antes de escribir no basta. El contexto solo escribe en sus colecciones, así que no puede guardar el estado en el documento del equipo.

## Opciones

1. **Un documento por equipo con su préstamo activo.** Su id es el del equipo. Existe mientras el equipo está prestado: prestar lo crea si no existe y devolver lo borra, cada uno en una transacción.
2. **Un documento por préstamo, con su estado.** Cada préstamo tiene su id y queda guardado al devolverlo. Otro documento por equipo apunta al préstamo activo.

## Decisión

La opción 1. La especificación no pide historial, y con un solo documento la regla se cumple por construcción: no puede haber dos préstamos activos con el mismo id.

## Consecuencias

- Prestar y devolver leen y escriben ese documento en una transacción. Si ya existe al prestar, la respuesta es 409; si no existe al devolver, también.
- Que el equipo existe se comprueba antes de la transacción con el contexto `equipos`. Es seguro porque los equipos no se borran.
- Los tests cubren dos préstamos a la vez y dos devoluciones a la vez del mismo equipo.
- Al devolver un equipo se pierde a quién estaba prestado. Si se pide un historial, hará falta un ADR nuevo con la opción 2.
