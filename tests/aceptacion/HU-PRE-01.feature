# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como técnico de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha de devolución, para saber a quién reclamar el equipo y cuándo.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado «Portátil 07» libre
    Cuando presta «Portátil 07» a Ana Pérez con devolución 2099-11-20
    Entonces la lista muestra «Portátil 07» prestado a Ana Pérez hasta el 2099-11-20 y la API responde 201 con prestado true

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado «Portátil 07» libre
    Cuando presta «Portátil 07» a Ana Pérez con devolución 2020-01-15
    Entonces la lista muestra «Portátil 07» prestado a Ana Pérez hasta el 2020-01-15 y la API responde 201 con devolucion «2020-01-15»

  @HU-PRE-01-3 @negativo
  Escenario: HU-PRE-01 criterio 3 (negativo)
    Dado «Portátil 07» libre
    Cuando presta «Portátil 07» a Ana Pérez con devolución 2026-02-30
    Entonces ve el error 400 «La fecha de devolución no es válida» y el equipo sigue libre

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado «Portátil 07» libre
    Cuando presta «Portátil 07» con devolución 2099-11-20 sin persona
    Entonces ve el error 400 «Faltan la persona o la fecha de devolución»

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado «Portátil 07» libre
    Cuando presta «Portátil 07» a Ana Pérez sin fecha de devolución
    Entonces ve el error 400 «Faltan la persona o la fecha de devolución» y el equipo sigue libre

  @HU-PRE-01-6 @negativo
  Escenario: HU-PRE-01 criterio 6 (negativo)
    Dado «Portátil 07» prestado a Ana Pérez
    Cuando presta «Portátil 07» a Luis Gómez con devolución 2099-12-01
    Entonces ve el error 409 «El equipo ya está prestado» y sigue prestado a Ana Pérez

  @HU-PRE-01-7 @negativo
  Escenario: HU-PRE-01 criterio 7 (negativo)
    Dado ningún equipo con id «no-existe»
    Cuando pide POST /api/equipos/no-existe/prestamo
    Entonces recibe 404 con {"error": "No existe el equipo"}
