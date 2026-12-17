# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como técnico de IT, quiero dar de alta un equipo con su nombre, para tener controlado cada equipo de la oficina sin duplicados.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado un técnico de IT con sesión iniciada y una lista sin ningún equipo llamado «Portátil 07»
    Cuando da de alta el equipo «Portátil 07»
    Entonces «Portátil 07» aparece en la lista como no prestado

  @HU-EQU-01-2 @negativo
  Escenario: HU-EQU-01 criterio 2 (negativo)
    Dado un técnico de IT con sesión iniciada y el nombre del equipo vacío
    Cuando confirma el alta
    Entonces ve «Falta el nombre del equipo» y la lista no cambia

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado un técnico de IT con sesión iniciada y el equipo «Portátil 07» en la lista
    Cuando da de alta el equipo « portátil 07 », con espacios al principio y al final
    Entonces ve «Ya hay un equipo con ese nombre» y la lista sigue con un solo «Portátil 07»
