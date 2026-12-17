# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-04
Característica: Devolver un equipo desde el inventario
  Como inventario de IT, quiero apuntar la devolución de un equipo por la API del anexo, para que IT pueda prestarlo de nuevo sin repetir el apunte en la aplicación.

  @HU-ACC-04-1 @positivo
  Escenario: HU-ACC-04 criterio 1 (positivo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces recibe 200 con el equipo «Portátil 07» y `prestado` `false`

  @HU-ACC-04-2 @negativo
  Escenario: HU-ACC-04 criterio 2 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y ningún equipo con el `id` «no-existe»
    Cuando envía `POST /api/equipos/no-existe/devolucion`
    Entonces recibe 404 con `{"error": "No existe el equipo"}`

  @HU-ACC-04-3 @negativo
  Escenario: HU-ACC-04 criterio 3 (negativo)
    Dado el inventario de IT con un token válido de su cuenta de servicio y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces recibe 409 con `{"error": "El equipo no está prestado"}`

  @HU-ACC-04-4 @negativo
  Escenario: HU-ACC-04 criterio 4 (negativo)
    Dado un sistema sin token de identidad de Google y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}` y el equipo sigue prestado a «Ana Pérez»
