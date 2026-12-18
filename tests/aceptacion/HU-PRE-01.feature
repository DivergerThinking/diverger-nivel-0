# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como persona de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha en que lo tiene que devolver, para saber a quién reclamar cada equipo.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado el equipo «Portátil 07» libre
    Cuando una persona de IT lo presta a Ana Pérez con devolución el 2099-11-20
    Entonces el equipo aparece prestado a Ana Pérez hasta el 2099-11-20 y la API responde 201

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado el equipo «Portátil 07» libre
    Cuando una persona de IT lo presta a Ana Pérez con devolución el 2020-01-15
    Entonces el préstamo se apunta con devolución el 2020-01-15

  @HU-PRE-01-3 @positivo
  Escenario: HU-PRE-01 criterio 3 (positivo)
    Dado una persona de IT en la lista con el equipo «Portátil 07» libre
    Cuando apunta en pantalla el préstamo a Ana Pérez con devolución el 2099-11-20
    Entonces el préstamo queda apuntado en no más de un minuto desde que abre el formulario

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado el equipo «Portátil 07» libre
    Cuando una persona de IT lo presta a Ana Pérez con devolución el 2026-02-30
    Entonces ve el mensaje «La fecha de devolución no es válida» y la API responde 400

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado el equipo «Portátil 07» libre
    Cuando una persona de IT lo presta sin indicar la persona
    Entonces ve el mensaje «Faltan la persona o la fecha de devolución» y la API responde 400

  @HU-PRE-01-6 @negativo
  Escenario: HU-PRE-01 criterio 6 (negativo)
    Dado el equipo «Portátil 07» prestado a Ana Pérez
    Cuando una persona de IT lo presta a Luis Gómez con devolución el 2099-12-01
    Entonces ve el mensaje «El equipo ya está prestado» y la API responde 409

  @HU-PRE-01-7 @negativo
  Escenario: HU-PRE-01 criterio 7 (negativo)
    Dado ningún equipo con id «no-existe»
    Cuando el inventario pide POST /api/equipos/no-existe/prestamo
    Entonces la API responde 404 con {"error": "No existe el equipo"}
