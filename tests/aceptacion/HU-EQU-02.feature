# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Ver los equipos y sus préstamos
  Como técnico de IT, quiero ver la lista de equipos con los prestados, a quién y hasta cuándo, para no dar por libre un equipo que está prestado.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado «Portátil 07» prestado a Ana Pérez hasta el 2099-11-20 y «Proyector sala 2» libre
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» prestado a Ana Pérez hasta el 2099-11-20 y «Proyector sala 2» como libre

  @HU-EQU-02-2 @negativo
  Escenario: HU-EQU-02 criterio 2 (negativo)
    Dado «Proyector sala 2» libre
    Cuando abre la lista de equipos
    Entonces «Proyector sala 2» no muestra persona ni fecha de devolución
