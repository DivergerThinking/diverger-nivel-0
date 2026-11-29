# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-ACC-02
Característica: Conectar el inventario de IT a la API
  Como inventario de IT, quiero llamar a la API con el token de identidad de Google de mi cuenta de servicio, para leer y apuntar préstamos sin que una persona inicie sesión.

  @HU-ACC-02-1 @positivo
  Escenario: HU-ACC-02 criterio 1 (positivo)
    Dado el inventario de IT con un token de identidad de Google de su cuenta de servicio, con el correo verificado y emitido para el cliente OAuth de la aplicación
    Cuando envía GET /api/equipos con ese token
    Entonces recibe 200 con la lista de equipos

  @HU-ACC-02-2 @negativo
  Escenario: HU-ACC-02 criterio 2 (negativo)
    Dado el inventario de IT sin token
    Cuando envía GET /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}

  @HU-ACC-02-3 @negativo
  Escenario: HU-ACC-02 criterio 3 (negativo)
    Dado un token de identidad de Google emitido para otro cliente OAuth
    Cuando el inventario de IT envía POST /api/equipos con {"nombre": "Portátil 09"} y ese token
    Entonces recibe 401 con {"error": "Inicia sesión con Google."} y no se crea ningún equipo

  @HU-ACC-02-4 @negativo
  Escenario: HU-ACC-02 criterio 4 (negativo)
    Dado un token de identidad de Google emitido para el cliente OAuth de la aplicación, con el correo sin verificar
    Cuando el inventario de IT envía GET /api/equipos con ese token
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}
