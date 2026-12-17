# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-02
Característica: Dar de alta equipos desde el inventario
  Como inventario de IT, quiero dar de alta equipos a través de la API, para que el equipo de IT no tenga que escribir dos veces cada equipo nuevo.

  @HU-ACC-02-1 @positivo
  Escenario: HU-ACC-02 criterio 1 (positivo)
    Dado el inventario con un token válido de su cuenta de servicio y ningún equipo llamado «Portátil 07»
    Cuando envía POST /api/equipos con {"nombre": "Portátil 07"}
    Entonces recibe un 201 con el id del equipo, "nombre": "Portátil 07" y "prestado": false

  @HU-ACC-02-2 @negativo
  Escenario: HU-ACC-02 criterio 2 (negativo)
    Dado el inventario con un token válido
    Cuando envía POST /api/equipos con {"nombre": ""}
    Entonces recibe un 400 con {"error": "Falta el nombre del equipo"} y no se guarda ningún equipo

  @HU-ACC-02-3 @negativo
  Escenario: HU-ACC-02 criterio 3 (negativo)
    Dado el inventario con un token válido y el equipo «Portátil 07» ya dado de alta
    Cuando envía POST /api/equipos con {"nombre": " portátil 07 "}
    Entonces recibe un 409 con {"error": "Ya hay un equipo con ese nombre"} y sigue habiendo un solo «Portátil 07»

  @HU-ACC-02-4 @negativo
  Escenario: HU-ACC-02 criterio 4 (negativo)
    Dado el inventario con un token de Google emitido para el cliente OAuth de otra aplicación
    Cuando envía POST /api/equipos con {"nombre": "Portátil 08"}
    Entonces recibe un 401 con {"error": "Inicia sesión con Google."} y «Portátil 08» no se guarda
