# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-PRE-03
Característica: Apuntar la devolución de un equipo
  Como técnico de IT, quiero apuntar la devolución de un equipo prestado, para que vuelva a figurar como libre y se pueda prestar a otra persona.

  @HU-PRE-03-1 @positivo
  Escenario: HU-PRE-03 criterio 1 (positivo)
    Dado un técnico de IT con la sesión iniciada y «Portátil 07» prestado a «Ana Pérez» hasta el 2026-12-15
    Cuando apunta la devolución de «Portátil 07»
    Entonces «Portátil 07» aparece en la lista como no prestado, sin persona ni fecha de devolución

  @HU-PRE-03-2 @positivo
  Escenario: HU-PRE-03 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y «Portátil 07» prestado a «Ana Pérez»
    Cuando envía POST /api/equipos/{id}/devolucion con el id de «Portátil 07»
    Entonces recibe 200 con el equipo y "prestado": false

  @HU-PRE-03-3 @negativo
  Escenario: HU-PRE-03 criterio 3 (negativo)
    Dado el inventario de IT con un token válido y «Proyector sala 2» sin prestar
    Cuando envía POST /api/equipos/{id}/devolucion con el id de «Proyector sala 2»
    Entonces recibe 409 con {"error": "El equipo no está prestado"} y el equipo sigue sin prestar

  @HU-PRE-03-4 @negativo
  Escenario: HU-PRE-03 criterio 4 (negativo)
    Dado el inventario de IT con un token válido y ningún equipo con el id «no-existe»
    Cuando envía POST /api/equipos/no-existe/devolucion
    Entonces recibe 404 con {"error": "No existe el equipo"}
