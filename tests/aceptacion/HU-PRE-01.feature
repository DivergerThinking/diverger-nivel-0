# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como técnico de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha de devolución, para saber quién responde de cada equipo que sale de IT.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado un técnico de IT con sesión iniciada y el equipo «Portátil 07» sin prestar
    Cuando apunta su préstamo a «Ana Pérez» hasta el 2099-11-20
    Entonces «Portátil 07» aparece como prestado a «Ana Pérez» hasta el 2099-11-20

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado un técnico de IT con sesión iniciada y el equipo «Proyector sala 2» sin prestar
    Cuando apunta con retraso su préstamo a «Ana Pérez» hasta el 2020-01-15, una fecha pasada
    Entonces «Proyector sala 2» aparece como prestado a «Ana Pérez» hasta el 2020-01-15

  @HU-PRE-01-3 @positivo
  Escenario: HU-PRE-01 criterio 3 (positivo)
    Dado un técnico de IT que abre la lista de equipos a las 10:00:00, con «Portátil 07» sin prestar
    Cuando apunta su préstamo a «Ana Pérez» hasta el 2099-11-20
    Entonces «Portátil 07» aparece como prestado a las 10:01:00 o antes, es decir, en un minuto como máximo

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado un técnico de IT con sesión iniciada, el equipo «Portátil 07» sin prestar y la persona del préstamo vacía
    Cuando confirma el préstamo hasta el 2099-11-20
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado un técnico de IT con sesión iniciada, el equipo «Portátil 07» sin prestar y la fecha de devolución vacía
    Cuando confirma el préstamo a «Ana Pérez»
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar

  @HU-PRE-01-6 @negativo
  Escenario: HU-PRE-01 criterio 6 (negativo)
    Dado un técnico de IT con sesión iniciada y el equipo «Portátil 07» sin prestar
    Cuando apunta su préstamo a «Ana Pérez» hasta el 2026-02-30, una fecha que no existe
    Entonces ve «La fecha de devolución no es válida» y «Portátil 07» sigue sin prestar

  @HU-PRE-01-7 @negativo
  Escenario: HU-PRE-01 criterio 7 (negativo)
    Dado un técnico de IT con la lista abierta, en la que «Portátil 07» aparece sin prestar aunque otro técnico ya lo tiene apuntado a «Luis Gil»
    Cuando apunta su préstamo a «Ana Pérez» hasta el 2099-11-20
    Entonces ve «El equipo ya está prestado» y «Portátil 07» sigue prestado a «Luis Gil»
