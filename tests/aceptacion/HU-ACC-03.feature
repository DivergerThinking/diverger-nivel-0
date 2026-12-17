# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-03
Característica: Rechazar peticiones sin una sesión válida
  Como miembro del equipo de IT, quiero que la API rechace las peticiones sin una sesión válida de Google, para evitar que alguien sin identificar vea o cambie los préstamos.

  @HU-ACC-03-1 @positivo
  Escenario: HU-ACC-03 criterio 1 (positivo)
    Dado una petición con un token de identidad de Google de «it@example.com», con el correo verificado y emitido para el cliente OAuth de la aplicación
    Cuando llega a `GET /api/equipos`
    Entonces la respuesta es 200 con la lista de equipos

  @HU-ACC-03-2 @negativo
  Escenario: HU-ACC-03 criterio 2 (negativo)
    Dado una petición sin token de identidad
    Cuando llega a `GET /api/equipos`
    Entonces la respuesta es 401 con `{"error": "Inicia sesión con Google."}`

  @HU-ACC-03-3 @negativo
  Escenario: HU-ACC-03 criterio 3 (negativo)
    Dado una petición con un token de identidad de Google emitido para otro cliente OAuth
    Cuando llega a `GET /api/equipos`
    Entonces la respuesta es 401 con `{"error": "Inicia sesión con Google."}`

  @HU-ACC-03-4 @negativo
  Escenario: HU-ACC-03 criterio 4 (negativo)
    Dado una petición con un token de identidad de Google cuyo correo «it@example.com» no está verificado
    Cuando llega a `GET /api/equipos`
    Entonces la respuesta es 401 con `{"error": "Inicia sesión con Google."}`
