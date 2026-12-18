# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como persona de IT, quiero dar de alta un equipo con su nombre, para tener en la lista todos los equipos que se pueden prestar.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado una persona de IT con sesión iniciada y sin equipo «Portátil 07»
    Cuando da de alta el equipo «Portátil 07»
    Entonces el equipo aparece en la lista como no prestado y la API responde 201 con nombre «Portátil 07» y prestado false

  @HU-EQU-01-2 @negativo
  Escenario: HU-EQU-01 criterio 2 (negativo)
    Dado una persona de IT con sesión iniciada y el equipo «Portátil 07» ya dado de alta
    Cuando da de alta el equipo « portátil 07 »
    Entonces ve el mensaje «Ya hay un equipo con ese nombre» y la API responde 409

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado una persona de IT con sesión iniciada
    Cuando da de alta un equipo con el nombre vacío
    Entonces ve el mensaje «Falta el nombre del equipo» y la API responde 400
