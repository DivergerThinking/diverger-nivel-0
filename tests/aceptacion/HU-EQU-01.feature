# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-EQU-01
Característica: Dar de alta un equipo
  Como técnico de IT, quiero dar de alta un equipo de la oficina con su nombre, para tenerlo en la lista antes de prestarlo por primera vez.

  @HU-EQU-01-1 @positivo
  Escenario: HU-EQU-01 criterio 1 (positivo)
    Dado un técnico de IT con la sesión iniciada y una lista sin ningún equipo llamado «Portátil 07»
    Cuando da de alta el equipo «Portátil 07»
    Entonces «Portátil 07» aparece en la lista como no prestado

  @HU-EQU-01-2 @positivo
  Escenario: HU-EQU-01 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y una lista sin ningún equipo llamado «Proyector sala 2»
    Cuando envía POST /api/equipos con {"nombre": "Proyector sala 2"}
    Entonces recibe 201 con el id del equipo, "nombre": "Proyector sala 2" y "prestado": false

  @HU-EQU-01-3 @negativo
  Escenario: HU-EQU-01 criterio 3 (negativo)
    Dado un técnico de IT con la sesión iniciada y el nombre del equipo vacío
    Cuando da de alta el equipo
    Entonces ve «Falta el nombre del equipo» y la lista no cambia

  @HU-EQU-01-4 @negativo
  Escenario: HU-EQU-01 criterio 4 (negativo)
    Dado el inventario de IT con un token válido
    Cuando envía POST /api/equipos con {"nombre": ""}
    Entonces recibe 400 con {"error": "Falta el nombre del equipo"} y no se crea ningún equipo

  @HU-EQU-01-5 @negativo
  Escenario: HU-EQU-01 criterio 5 (negativo)
    Dado el inventario de IT con un token válido
    Cuando envía POST /api/equipos con el cuerpo {}, sin nombre
    Entonces recibe 400 con {"error": "Falta el nombre del equipo"} y no se crea ningún equipo
