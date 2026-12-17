# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-03
Característica: Apuntar una devolución
  Como persona del equipo de IT, quiero apuntar la devolución de un equipo prestado, para poder prestarlo a otra persona el mismo día.

  @HU-PRE-03-1 @positivo
  Escenario: HU-PRE-03 criterio 1 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099
    Cuando apunta la devolución de «Portátil 07»
    Entonces ve «Portátil 07» como libre, sin persona ni fecha de devolución

  @HU-PRE-03-2 @negativo
  Escenario: HU-PRE-03 criterio 2 (negativo)
    Dado una persona del equipo de IT con la lista abierta, donde «Portátil 07» aún aparece prestado aunque ya está devuelto
    Cuando apunta la devolución de «Portátil 07»
    Entonces ve «El equipo no está prestado» y «Portátil 07» sigue libre
