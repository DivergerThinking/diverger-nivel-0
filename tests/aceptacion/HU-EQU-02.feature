# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Ver la lista de equipos
  Como persona del equipo de IT, quiero ver todos los equipos de la oficina en una lista, para saber con qué equipos cuenta la oficina sin abrir la hoja de cálculo.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y los equipos «Portátil 07» y «Proyector sala 2» libres
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» y «Proyector sala 2», los dos como libres

  @HU-EQU-02-2 @negativo
  Escenario: HU-EQU-02 criterio 2 (negativo)
    Dado una persona del equipo de IT con sesión iniciada y ningún equipo dado de alta
    Cuando abre la lista de equipos
    Entonces ve «Todavía no hay equipos» y ninguna fila
