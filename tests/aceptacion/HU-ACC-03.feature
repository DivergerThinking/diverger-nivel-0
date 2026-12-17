# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-03
Característica: Prestar un equipo desde el inventario
  Como inventario de IT, quiero apuntar el préstamo de un equipo por la API del anexo, para que IT no dé por libre un equipo cuyo préstamo se apunta en el inventario.

  @HU-ACC-03-1 @positivo
  Escenario: HU-ACC-03 criterio 1 (positivo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces recibe 201 con el `id`, `nombre` «Portátil 07», `prestado` `true`, `persona` «Ana Pérez» y `devolucion` «2099-11-20»

  @HU-ACC-03-2 @negativo
  Escenario: HU-ACC-03 criterio 2 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"devolucion": "2099-11-20"}`
    Entonces recibe 400 con `{"error": "Faltan la persona o la fecha de devolución"}` y el equipo sigue sin prestar

  @HU-ACC-03-3 @negativo
  Escenario: HU-ACC-03 criterio 3 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2026-02-30"}`
    Entonces recibe 400 con `{"error": "La fecha de devolución no es válida"}` y el equipo sigue sin prestar

  @HU-ACC-03-4 @negativo
  Escenario: HU-ACC-03 criterio 4 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y ningún equipo con el `id` «no-existe»
    Cuando envía `POST /api/equipos/no-existe/prestamo` con `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces recibe 404 con `{"error": "No existe el equipo"}`

  @HU-ACC-03-5 @negativo
  Escenario: HU-ACC-03 criterio 5 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» prestado a «Luis Gil»
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces recibe 409 con `{"error": "El equipo ya está prestado"}` y el equipo sigue prestado a «Luis Gil»

  @HU-ACC-03-6 @negativo
  Escenario: HU-ACC-03 criterio 6 (negativo)
    Dado un sistema sin token de identidad de Google y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}` y el equipo sigue sin prestar
