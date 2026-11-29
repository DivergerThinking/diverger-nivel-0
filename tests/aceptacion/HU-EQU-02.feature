# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Evitar equipos con el nombre repetido
  Como técnico de IT, quiero recibir un aviso al dar de alta un equipo cuyo nombre ya existe, para no confundir dos equipos al apuntar un préstamo.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado una lista con el equipo «Portátil 07» y sin ningún «Portátil 07 bis»
    Cuando el técnico de IT da de alta «Portátil 07 bis»
    Entonces «Portátil 07 bis» aparece en la lista junto a «Portátil 07», porque el nombre no es el mismo

  @HU-EQU-02-2 @negativo
  Escenario: HU-EQU-02 criterio 2 (negativo)
    Dado una lista con el equipo «Portátil 07»
    Cuando el técnico de IT da de alta « portátil 07 », con un espacio al principio y otro al final
    Entonces ve «Ya hay un equipo con ese nombre» y la lista sigue con un solo «Portátil 07»

  @HU-EQU-02-3 @negativo
  Escenario: HU-EQU-02 criterio 3 (negativo)
    Dado una lista con el equipo «Portátil 07» y el inventario de IT con un token válido
    Cuando el inventario envía POST /api/equipos con {"nombre": "PORTÁTIL 07"}
    Entonces recibe 409 con {"error": "Ya hay un equipo con ese nombre"} y no se crea ningún equipo
