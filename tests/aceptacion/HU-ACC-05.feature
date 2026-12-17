# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-05
Característica: Entrar en la API con la cuenta de servicio
  Como inventario de IT, quiero entrar en la API con mi cuenta de servicio de Google, para conectarme sin depender de la sesión de una persona.

  @HU-ACC-05-1 @positivo
  Escenario: HU-ACC-05 criterio 1 (positivo)
    Dado el inventario de IT con un token de identidad de Google de su cuenta de servicio, con el correo verificado y emitido para el cliente OAuth de la aplicación
    Cuando envía `GET /api/equipos`
    Entonces recibe 200 con la lista de equipos

  @HU-ACC-05-2 @negativo
  Escenario: HU-ACC-05 criterio 2 (negativo)
    Dado un sistema sin token de identidad de Google
    Cuando envía `GET /api/equipos`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}`

  @HU-ACC-05-3 @negativo
  Escenario: HU-ACC-05 criterio 3 (negativo)
    Dado un sistema sin token de identidad de Google y ningún equipo llamado «Portátil 07»
    Cuando envía `POST /api/equipos` con `{"nombre": "Portátil 07"}`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}` y no se crea ningún equipo

  @HU-ACC-05-4 @negativo
  Escenario: HU-ACC-05 criterio 4 (negativo)
    Dado un sistema con un token de identidad de Google emitido para otro cliente OAuth
    Cuando envía `GET /api/equipos`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}`

  @HU-ACC-05-5 @negativo
  Escenario: HU-ACC-05 criterio 5 (negativo)
    Dado una persona con un token de identidad de Google emitido para el cliente OAuth de la aplicación y el correo «ana@example.com» sin verificar
    Cuando envía `GET /api/equipos`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}`
