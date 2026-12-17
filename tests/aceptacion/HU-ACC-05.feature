# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-05
Característica: Apuntar devoluciones desde el inventario
  Como inventario de IT, quiero apuntar las devoluciones a través de la API, para que el equipo de IT pueda volver a prestar el equipo el mismo día.

  @HU-ACC-05-1 @positivo
  Escenario: HU-ACC-05 criterio 1 (positivo)
    Dado el inventario con un token válido y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía POST /api/equipos/{id}/devolucion de ese equipo
    Entonces recibe un 200 con id, "nombre": "Portátil 07" y "prestado": false

  @HU-ACC-05-2 @negativo
  Escenario: HU-ACC-05 criterio 2 (negativo)
    Dado el inventario con un token válido y ningún equipo con el id «no-existe»
    Cuando envía POST /api/equipos/no-existe/devolucion
    Entonces recibe un 404 con {"error": "No existe el equipo"}

  @HU-ACC-05-3 @negativo
  Escenario: HU-ACC-05 criterio 3 (negativo)
    Dado el inventario con un token válido y el equipo «Portátil 07» libre
    Cuando envía POST /api/equipos/{id}/devolucion de ese equipo
    Entonces recibe un 409 con {"error": "El equipo no está prestado"}

  @HU-ACC-05-4 @negativo
  Escenario: HU-ACC-05 criterio 4 (negativo)
    Dado el inventario sin token y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía POST /api/equipos/{id}/devolucion de ese equipo
    Entonces recibe un 401 con {"error": "Inicia sesión con Google."} y el equipo sigue prestado a «Ana Pérez»
