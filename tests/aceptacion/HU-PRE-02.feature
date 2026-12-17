# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Apuntar una devolución
  Como miembro del equipo de IT, quiero apuntar la devolución de un equipo prestado, para poder prestarlo a otra persona y no reclamarlo a quien ya lo devolvió.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado un miembro del equipo de IT con sesión iniciada y el equipo «Portátil 07» prestado a «Ana Pérez» hasta el 20/11/2099
    Cuando apunta desde la pantalla la devolución de «Portátil 07»
    Entonces ve en la lista «Portátil 07» como equipo sin prestar, sin persona ni fecha de devolución

  @HU-PRE-02-2 @positivo
  Escenario: HU-PRE-02 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces la respuesta es 200 con `id`, `nombre` «Portátil 07» y `prestado: false`

  @HU-PRE-02-3 @negativo
  Escenario: HU-PRE-02 criterio 3 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces la respuesta es 409 con `{"error": "El equipo no está prestado"}` y «Portátil 07» sigue sin prestar

  @HU-PRE-02-4 @negativo
  Escenario: HU-PRE-02 criterio 4 (negativo)
    Dado el inventario de IT con un token válido y ningún equipo con el `id` «no-existe»
    Cuando envía `POST /api/equipos/no-existe/devolucion`
    Entonces la respuesta es 404 con `{"error": "No existe el equipo"}`

  @HU-PRE-02-5 @negativo
  Escenario: HU-PRE-02 criterio 5 (negativo)
    Dado un miembro del equipo de IT con la lista abierta, en la que «Portátil 07» aparece prestado aunque otra persona acaba de apuntar su devolución
    Cuando apunta la devolución de «Portátil 07»
    Entonces ve «El equipo no está prestado» y «Portátil 07» sigue sin prestar
