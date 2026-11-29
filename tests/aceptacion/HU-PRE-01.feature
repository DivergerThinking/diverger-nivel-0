# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-PRE-01
Característica: Apuntar un préstamo
  Como técnico de IT, quiero apuntar el préstamo de un equipo con la persona y la fecha en que lo tiene que devolver, para saber a quién reclamarlo y no dar por libre un equipo prestado.

  @HU-PRE-01-1 @positivo
  Escenario: HU-PRE-01 criterio 1 (positivo)
    Dado un técnico de IT con la sesión iniciada y el equipo «Portátil 07» sin prestar
    Cuando apunta el préstamo de «Portátil 07» a «Ana Pérez» con devolución el 2026-12-15
    Entonces «Portátil 07» aparece en la lista como prestado a «Ana Pérez» hasta el 15 de diciembre de 2026

  @HU-PRE-01-2 @positivo
  Escenario: HU-PRE-01 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Proyector sala 2» sin prestar
    Cuando envía POST /api/equipos/{id}/prestamo con {"persona": "Ana Pérez", "devolucion": "2026-12-15"}
    Entonces recibe 201 con el id, "nombre": "Proyector sala 2", "prestado": true, "persona": "Ana Pérez" y "devolucion": "2026-12-15"

  @HU-PRE-01-3 @negativo
  Escenario: HU-PRE-01 criterio 3 (negativo)
    Dado un técnico de IT con la sesión iniciada, el equipo «Portátil 07» sin prestar y la persona del préstamo vacía
    Cuando apunta el préstamo con devolución el 2026-12-15
    Entonces ve «Faltan la persona o la fecha de devolución» y «Portátil 07» sigue sin prestar

  @HU-PRE-01-4 @negativo
  Escenario: HU-PRE-01 criterio 4 (negativo)
    Dado el equipo «Portátil 07» prestado a «Ana Pérez» hasta el 2026-12-15
    Cuando el técnico de IT apunta otro préstamo de «Portátil 07» a «Luis Gómez»
    Entonces ve «El equipo ya está prestado» y «Portátil 07» sigue prestado a «Ana Pérez»

  @HU-PRE-01-5 @negativo
  Escenario: HU-PRE-01 criterio 5 (negativo)
    Dado el inventario de IT con un token válido y ningún equipo con el id «no-existe»
    Cuando envía POST /api/equipos/no-existe/prestamo con {"persona": "Ana Pérez", "devolucion": "2026-12-15"}
    Entonces recibe 404 con {"error": "No existe el equipo"}

  @HU-PRE-01-6 @negativo
  Escenario: HU-PRE-01 criterio 6 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Proyector sala 2» sin prestar
    Cuando envía POST /api/equipos/{id}/prestamo con {"persona": "Ana Pérez"}, sin devolucion
    Entonces recibe 400 con {"error": "Faltan la persona o la fecha de devolución"} y «Proyector sala 2» sigue sin prestar
