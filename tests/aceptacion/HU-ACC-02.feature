# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-02
Característica: Conectar el inventario de IT a la API
  Como inventario de IT, quiero usar la API del anexo con una cuenta de servicio de Google, para que el inventario siga funcionando con una API exactamente igual a la del anexo.

  @HU-ACC-02-1 @positivo
  Escenario: HU-ACC-02 criterio 1 (positivo)
    Dado el inventario con un token de identidad de Google de su cuenta de servicio, con el correo verificado y emitido para el cliente OAuth de la aplicación
    Cuando pide GET /api/equipos
    Entonces recibe 200 con la lista de equipos

  @HU-ACC-02-2 @positivo
  Escenario: HU-ACC-02 criterio 2 (positivo)
    Dado el inventario con un token válido de su cuenta de servicio y el equipo «Portátil 07» prestado
    Cuando pide POST /api/equipos/{id}/devolucion de ese equipo
    Entonces recibe 200 con id, nombre «Portátil 07» y prestado false

  @HU-ACC-02-3 @negativo
  Escenario: HU-ACC-02 criterio 3 (negativo)
    Dado el inventario con un token emitido para otro cliente OAuth
    Cuando pide GET /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}

  @HU-ACC-02-4 @negativo
  Escenario: HU-ACC-02 criterio 4 (negativo)
    Dado una cuenta de Google con el correo sin verificar y un token emitido para el cliente OAuth de la aplicación
    Cuando pide GET /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}
