# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como persona del equipo de IT, quiero dar de alta un equipo con su nombre, para tener cada equipo de la oficina en una lista única con un nombre que no se repite.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado una persona del equipo de IT con sesión iniciada y ningún equipo llamado «Portátil 07»
    Cuando da de alta el equipo «Portátil 07»
    Entonces ve «Portátil 07» como equipo libre

  @HU-EQU-01-2 @negativo
  Escenario: HU-EQU-01 criterio 2 (negativo)
    Dado una persona del equipo de IT con sesión iniciada y el nombre del equipo vacío
    Cuando confirma el alta
    Entonces ve «Falta el nombre del equipo» y no se guarda ningún equipo

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado una persona del equipo de IT con sesión iniciada y el equipo «Portátil 07» ya dado de alta
    Cuando da de alta el equipo « portátil 07 »
    Entonces ve «Ya hay un equipo con ese nombre» y sigue habiendo un solo «Portátil 07»
