# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como miembro del equipo de IT, quiero dar de alta un equipo con su nombre, para que ningún equipo de la oficina quede sin controlar ni aparezca dos veces.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado un miembro del equipo de IT con sesión iniciada y ningún equipo llamado «Portátil 07»
    Cuando da de alta «Portátil 07» desde la pantalla
    Entonces ve «Portátil 07» en la pantalla como equipo sin prestar

  @HU-EQU-01-2 @positivo
  Escenario: HU-EQU-01 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y ningún equipo llamado «Portátil 07»
    Cuando envía `POST /api/equipos` con `{"nombre": "Portátil 07"}`
    Entonces la respuesta es 201 con un `id`, `nombre` «Portátil 07» y `prestado: false`

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado el inventario de IT con un token válido
    Cuando envía `POST /api/equipos` con `{"nombre": ""}`
    Entonces la respuesta es 400 con `{"error": "Falta el nombre del equipo"}` y no se guarda ningún equipo

  @HU-EQU-01-4 @negativo
  Escenario: HU-EQU-01 criterio 4 (negativo)
    Dado el inventario de IT con un token válido
    Cuando envía `POST /api/equipos` con `{}`
    Entonces la respuesta es 400 con `{"error": "Falta el nombre del equipo"}` y no se guarda ningún equipo

  @HU-EQU-01-5 @negativo
  Escenario: HU-EQU-01 criterio 5 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» ya dado de alta
    Cuando envía `POST /api/equipos` con `{"nombre": " portátil 07 "}`
    Entonces la respuesta es 409 con `{"error": "Ya hay un equipo con ese nombre"}` y sigue habiendo un solo «Portátil 07»

  @HU-EQU-01-6 @negativo
  Escenario: HU-EQU-01 criterio 6 (negativo)
    Dado un miembro del equipo de IT con sesión iniciada y el equipo «Portátil 07» ya dado de alta
    Cuando da de alta «Portátil 07» desde la pantalla
    Entonces ve «Ya hay un equipo con ese nombre» y no se guarda otro equipo

  @HU-EQU-01-7 @negativo
  Escenario: HU-EQU-01 criterio 7 (negativo)
    Dado un miembro del equipo de IT con sesión iniciada y el nombre vacío en la pantalla de alta
    Cuando confirma el alta
    Entonces ve «Falta el nombre del equipo» y no se guarda ningún equipo
