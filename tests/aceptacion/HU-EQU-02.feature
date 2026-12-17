# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Ver qué equipos están prestados
  Como técnico de IT, quiero ver qué equipos están prestados, a quién y hasta cuándo, para saber con qué equipos puedo contar y a quién reclamar los demás.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado un técnico de IT con sesión iniciada y el equipo «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» como prestado, con la persona «Ana Pérez» y la fecha de devolución 2099-11-20

  @HU-EQU-02-2 @positivo
  Escenario: HU-EQU-02 criterio 2 (positivo)
    Dado un técnico de IT con sesión iniciada y el equipo «Proyector sala 2» sin prestar
    Cuando abre la lista de equipos
    Entonces ve «Proyector sala 2» como no prestado, sin persona ni fecha de devolución

  @HU-EQU-02-3 @negativo
  Escenario: HU-EQU-02 criterio 3 (negativo)
    Dado un técnico de IT con sesión iniciada y ningún equipo dado de alta
    Cuando abre la lista de equipos
    Entonces ve la lista vacía, sin ningún equipo
