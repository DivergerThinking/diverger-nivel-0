# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como miembro del equipo de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha de devolución, para saber a quién reclamarlo y no ofrecer un equipo que no está libre.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado un miembro del equipo de IT con sesión iniciada y el equipo «Portátil 07» sin prestar
    Cuando apunta desde la pantalla el préstamo de «Portátil 07» a «Ana Pérez» hasta el 20/11/2099
    Entonces ve en la lista «Portátil 07» como prestado

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces la respuesta es 201 con `id`, `nombre` «Portátil 07», `prestado: true`, `persona` «Ana Pérez» y `devolucion` «2099-11-20»

  @HU-PRE-01-3 @positivo
  Escenario: HU-PRE-01 criterio 3 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía su préstamo con `{"persona": "Ana Pérez", "devolucion": "2020-01-15"}`, una fecha pasada
    Entonces la respuesta es 201 con `prestado: true` y `devolucion` «2020-01-15»

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado un miembro del equipo de IT con la lista abierta, en la que «Portátil 07» aparece sin prestar aunque otra persona acaba de prestarlo a «Ana Pérez»
    Cuando apunta el préstamo de «Portátil 07» a «Luis Gil» hasta el 01/12/2099
    Entonces ve «El equipo ya está prestado» y «Portátil 07» sigue prestado a «Ana Pérez»

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» prestado a «Ana Pérez» hasta «2099-11-20»
    Cuando envía su préstamo con `{"persona": "Luis Gil", "devolucion": "2099-12-01"}`
    Entonces la respuesta es 409 con `{"error": "El equipo ya está prestado"}` y «Portátil 07» sigue prestado a «Ana Pérez» hasta «2099-11-20»
