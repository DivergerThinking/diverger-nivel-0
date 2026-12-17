# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Ver los equipos prestados
  Como persona del equipo de IT, quiero ver a quién está prestado cada equipo y hasta cuándo, para no prometer a nadie un portátil que no está libre.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» como prestado, con «Ana Pérez» y «20/11/2099»

  @HU-PRE-02-2 @negativo
  Escenario: HU-PRE-02 criterio 2 (negativo)
    Dado una persona sin sesión iniciada y «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099
    Cuando abre la lista de equipos
    Entonces ve «Inicia sesión con Google.» y no ve ni «Portátil 07» ni «Ana Pérez»
