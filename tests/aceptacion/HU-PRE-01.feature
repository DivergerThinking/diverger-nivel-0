# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como persona del equipo de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha de devolución, para saber a quién reclamar el equipo si no vuelve.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y el equipo «Portátil 07» libre
    Cuando apunta su préstamo a «Ana Pérez» con devolución el 20/11/2099
    Entonces ve «Portátil 07» como prestado

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y el equipo «Portátil 07» libre
    Cuando apunta su préstamo a «Ana Pérez» con la fecha pasada 15/01/2026
    Entonces el préstamo se guarda con esa fecha y «Portátil 07» aparece como prestado

  @HU-PRE-01-3 @positivo
  Escenario: HU-PRE-01 criterio 3 (positivo)
    Dado una persona del equipo de IT que abre la lista de equipos a las 10:00:00, con «Portátil 07» libre
    Cuando apunta su préstamo a «Ana Pérez» con devolución el 20/11/2099
    Entonces ve «Portátil 07» como prestado a las 10:01:00 como muy tarde, un minuto después de abrir la lista

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado una persona del equipo de IT con el préstamo de «Portátil 07» a medias, con devolución el 20/11/2099 y sin persona
    Cuando confirma el préstamo
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue libre

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado una persona del equipo de IT con el préstamo de «Portátil 07» a medias, para «Ana Pérez» y sin fecha de devolución
    Cuando confirma el préstamo
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue libre

  @HU-PRE-01-6 @negativo
  Escenario: HU-PRE-01 criterio 6 (negativo)
    Dado una persona del equipo de IT con la lista abierta, donde «Portátil 07» aún aparece libre aunque ya está prestado a «Ana Pérez»
    Cuando apunta su préstamo a «Luis Gil» con devolución el 01/12/2099
    Entonces ve «El equipo ya está prestado» y «Portátil 07» sigue prestado a «Ana Pérez»
