# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-02
Característica: Dar de alta y consultar equipos desde el inventario
  Como inventario de IT, quiero dar de alta y consultar equipos por la API del anexo, para trabajar con los mismos equipos que ve IT sin copiarlos a mano.

  @HU-ACC-02-1 @positivo
  Escenario: HU-ACC-02 criterio 1 (positivo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y ningún equipo llamado «Portátil 07»
    Cuando envía `POST /api/equipos` con `{"nombre": "Portátil 07"}`
    Entonces recibe 201 con el `id` del equipo, `nombre` «Portátil 07» y `prestado` con valor `false`

  @HU-ACC-02-2 @positivo
  Escenario: HU-ACC-02 criterio 2 (positivo)
    Dado el inventario de IT con un token válido de su cuenta de servicio, «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20 y «Proyector sala 2» sin prestar
    Cuando envía `GET /api/equipos`
    Entonces recibe 200 con los dos equipos: «Portátil 07» con `prestado` `true`, `persona` «Ana Pérez» y `devolucion` «2099-11-20», y «Proyector sala 2» con `prestado` `false`, sin `persona` ni `devolucion`

  @HU-ACC-02-3 @negativo
  Escenario: HU-ACC-02 criterio 3 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio
    Cuando envía `POST /api/equipos` con `{"nombre": ""}`
    Entonces recibe 400 con `{"error": "Falta el nombre del equipo"}` y no se crea ningún equipo

  @HU-ACC-02-4 @negativo
  Escenario: HU-ACC-02 criterio 4 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» dado de alta
    Cuando envía `POST /api/equipos` con `{"nombre": " portátil 07 "}`
    Entonces recibe 409 con `{"error": "Ya hay un equipo con ese nombre"}` y no se crea ningún equipo

  @HU-ACC-02-5 @negativo
  Escenario: HU-ACC-02 criterio 5 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio
    Cuando envía `POST /api/equipos` con `{}`, sin el campo `nombre`
    Entonces recibe 400 con `{"error": "Falta el nombre del equipo"}` y no se crea ningún equipo
