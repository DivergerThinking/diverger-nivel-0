# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-03
Característica: Apuntar préstamos desde el inventario
  Como inventario de IT, quiero apuntar los préstamos a través de la API, para que el equipo de IT no dé por libre un equipo ya prestado.

  @HU-ACC-03-1 @positivo
  Escenario: HU-ACC-03 criterio 1 (positivo)
    Dado el inventario con un token válido y el equipo «Portátil 07» libre
    Cuando envía POST /api/equipos/{id}/prestamo de ese equipo con {"persona": "Ana Pérez", "devolucion": "2099-11-20"}
    Entonces recibe un 201 con id, "nombre": "Portátil 07", "prestado": true, "persona": "Ana Pérez" y "devolucion": "2099-11-20"

  @HU-ACC-03-2 @negativo
  Escenario: HU-ACC-03 criterio 2 (negativo)
    Dado el inventario con un token válido y el equipo «Portátil 07» libre
    Cuando envía POST /api/equipos/{id}/prestamo de ese equipo con {"persona": "Ana Pérez"}
    Entonces recibe un 400 con {"error": "Faltan la persona o la fecha de devolución"} y el equipo sigue libre

  @HU-ACC-03-3 @negativo
  Escenario: HU-ACC-03 criterio 3 (negativo)
    Dado el inventario con un token válido y el equipo «Portátil 07» libre
    Cuando envía POST /api/equipos/{id}/prestamo de ese equipo con {"persona": "Ana Pérez", "devolucion": "2026-02-30"}
    Entonces recibe un 400 con {"error": "La fecha de devolución no es válida"} y el equipo sigue libre

  @HU-ACC-03-4 @negativo
  Escenario: HU-ACC-03 criterio 4 (negativo)
    Dado el inventario con un token válido y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía POST /api/equipos/{id}/prestamo de ese equipo con {"persona": "Luis Gil", "devolucion": "2099-12-01"}
    Entonces recibe un 409 con {"error": "El equipo ya está prestado"} y el equipo sigue prestado a «Ana Pérez»

  @HU-ACC-03-5 @negativo
  Escenario: HU-ACC-03 criterio 5 (negativo)
    Dado el inventario con un token válido y ningún equipo con el id «no-existe»
    Cuando envía POST /api/equipos/no-existe/prestamo con {"persona": "Ana Pérez", "devolucion": "2099-11-20"}
    Entonces recibe un 404 con {"error": "No existe el equipo"}

  @HU-ACC-03-6 @negativo
  Escenario: HU-ACC-03 criterio 6 (negativo)
    Dado el inventario sin token y el equipo «Portátil 07» libre
    Cuando envía POST /api/equipos/{id}/prestamo de ese equipo con {"persona": "Ana Pérez", "devolucion": "2099-11-20"}
    Entonces recibe un 401 con {"error": "Inicia sesión con Google."} y el equipo sigue libre
