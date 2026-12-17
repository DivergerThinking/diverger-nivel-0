# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-04
Característica: Consultar los equipos desde el inventario
  Como inventario de IT, quiero consultar los equipos y sus préstamos a través de la API, para mostrar el mismo estado que ve el equipo de IT sin copiarlo a mano.

  @HU-ACC-04-1 @positivo
  Escenario: HU-ACC-04 criterio 1 (positivo)
    Dado el inventario con un token válido de su cuenta de servicio, «Proyector sala 2» libre y «Portátil 07» prestado a «Ana Pérez» hasta el 2099-11-20
    Cuando envía GET /api/equipos
    Entonces recibe un 200 con los dos equipos: «Proyector sala 2» con id, nombre y "prestado": false, y «Portátil 07» con id, nombre, "prestado": true, "persona": "Ana Pérez" y "devolucion": "2099-11-20"

  @HU-ACC-04-2 @negativo
  Escenario: HU-ACC-04 criterio 2 (negativo)
    Dado el inventario sin token
    Cuando envía GET /api/equipos
    Entonces recibe un 401 con {"error": "Inicia sesión con Google."} y ningún equipo

  @HU-ACC-04-3 @negativo
  Escenario: HU-ACC-04 criterio 3 (negativo)
    Dado el inventario con un token de Google cuyo correo «inventario@example.com» no está verificado
    Cuando envía GET /api/equipos
    Entonces recibe un 401 con {"error": "Inicia sesión con Google."} y ningún equipo
