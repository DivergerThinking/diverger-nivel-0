# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Apuntar una devolución
  Como técnico de IT, quiero apuntar la devolución de un equipo prestado, para poder prestarlo de nuevo sin dudar de si está libre.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado un técnico de IT con sesión iniciada y el equipo «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20
    Cuando apunta la devolución de «Portátil 07»
    Entonces «Portátil 07» aparece como no prestado, sin persona ni fecha de devolución

  @HU-PRE-02-2 @negativo
  Escenario: HU-PRE-02 criterio 2 (negativo)
    Dado un técnico de IT con la lista abierta, en la que «Portátil 07» aparece prestado aunque otro técnico ya tiene apuntada su devolución
    Cuando apunta la devolución de «Portátil 07»
    Entonces ve «El equipo no está prestado» y «Portátil 07» sigue sin prestar
