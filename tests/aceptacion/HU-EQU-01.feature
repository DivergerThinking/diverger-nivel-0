# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como técnico de IT, quiero dar de alta un equipo con su nombre, para tener controlados todos los equipos que se pueden prestar sin depender de la hoja de cálculo.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado un técnico de IT con sesión iniciada y sin ningún equipo «Portátil 07»
    Cuando da de alta el equipo «Portátil 07»
    Entonces el equipo aparece en la lista como no prestado y la API responde 201 con nombre «Portátil 07» y prestado false

  @HU-EQU-01-2 @negativo
  Escenario: HU-EQU-01 criterio 2 (negativo)
    Dado un técnico de IT con sesión iniciada
    Cuando da de alta un equipo con el nombre vacío
    Entonces ve el error 400 «Falta el nombre del equipo» y no se crea ningún equipo

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado un equipo «Portátil 07» ya dado de alta
    Cuando da de alta el equipo « portátil 07 »
    Entonces ve el error 409 «Ya hay un equipo con ese nombre» y la lista sigue con un solo «Portátil 07»
