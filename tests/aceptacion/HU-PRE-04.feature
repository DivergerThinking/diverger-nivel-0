# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-04
Característica: Rechazar un préstamo con datos incorrectos
  Como miembro del equipo de IT, quiero saber qué dato falta o está mal al apuntar un préstamo, para corregirlo en el momento y que todos los préstamos tengan persona y fecha.

  @HU-PRE-04-1 @positivo
  Escenario: HU-PRE-04 criterio 1 (positivo)
    Dado un miembro del equipo de IT que ve «Faltan la persona o la fecha de devolución» al prestar «Portátil 07» y completa la persona con «Ana Pérez» y la fecha con el 20/11/2099
    Cuando confirma el préstamo
    Entonces ve en la lista «Portátil 07» como prestado

  @HU-PRE-04-2 @negativo
  Escenario: HU-PRE-04 criterio 2 (negativo)
    Dado un miembro del equipo de IT con el préstamo de «Portátil 07» a medias, con la fecha 20/11/2099 y la persona vacía
    Cuando confirma el préstamo
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar

  @HU-PRE-04-3 @negativo
  Escenario: HU-PRE-04 criterio 3 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía su préstamo con `{"devolucion": "2099-11-20"}`, sin persona
    Entonces la respuesta es 400 con `{"error": "Faltan la persona o la fecha de devolución"}` y «Portátil 07» sigue sin prestar

  @HU-PRE-04-4 @negativo
  Escenario: HU-PRE-04 criterio 4 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía su préstamo con `{"persona": "Ana Pérez"}`, sin fecha de devolución
    Entonces la respuesta es 400 con `{"error": "Faltan la persona o la fecha de devolución"}` y «Portátil 07» sigue sin prestar

  @HU-PRE-04-5 @negativo
  Escenario: HU-PRE-04 criterio 5 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía su préstamo con `{"persona": "Ana Pérez", "devolucion": "2026-02-30"}`
    Entonces la respuesta es 400 con `{"error": "La fecha de devolución no es válida"}` y «Portátil 07» sigue sin prestar

  @HU-PRE-04-6 @negativo
  Escenario: HU-PRE-04 criterio 6 (negativo)
    Dado el inventario de IT con un token válido y ningún equipo con el `id` «no-existe»
    Cuando envía `POST /api/equipos/no-existe/prestamo` con `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces la respuesta es 404 con `{"error": "No existe el equipo"}`
