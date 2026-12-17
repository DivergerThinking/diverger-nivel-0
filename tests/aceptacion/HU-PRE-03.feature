# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-03
Característica: Ver quién tiene cada equipo
  Como miembro del equipo de IT, quiero ver a quién está prestado cada equipo y hasta cuándo, para reclamarlo a la persona correcta antes de que se pierda.

  @HU-PRE-03-1 @positivo
  Escenario: HU-PRE-03 criterio 1 (positivo)
    Dado un miembro del equipo de IT con sesión iniciada y el equipo «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» como prestado a «Ana Pérez» hasta el 20/11/2099

  @HU-PRE-03-2 @positivo
  Escenario: HU-PRE-03 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» prestado a «Ana Pérez» hasta «2099-11-20»
    Cuando envía `GET /api/equipos`
    Entonces la respuesta es 200 con una lista en la que «Portátil 07» tiene `prestado: true`, `persona` «Ana Pérez» y `devolucion` «2099-11-20»

  @HU-PRE-03-3 @negativo
  Escenario: HU-PRE-03 criterio 3 (negativo)
    Dado un miembro del equipo de IT con sesión iniciada, el equipo «Portátil 07» prestado a «Ana Pérez» y el equipo «Proyector sala 2» sin prestar
    Cuando abre la lista de equipos
    Entonces ve «Proyector sala 2» como equipo sin prestar, sin persona ni fecha de devolución
