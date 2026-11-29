# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Aceptar solo fechas de devolución que existan
  Como técnico de IT, quiero apuntar un préstamo cuya fecha de devolución sea una fecha que exista, incluida una ya pasada, para registrar con retraso los préstamos sin que quede en la lista una fecha imposible.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado el 29 de noviembre de 2026, un técnico de IT con la sesión iniciada y el equipo «Portátil 07» sin prestar
    Cuando apunta el préstamo a «Ana Pérez» con devolución el 2026-11-20, una fecha pasada
    Entonces «Portátil 07» aparece como prestado a «Ana Pérez» hasta el 20 de noviembre de 2026

  @HU-PRE-02-2 @negativo
  Escenario: HU-PRE-02 criterio 2 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía el préstamo con {"persona": "Ana Pérez", "devolucion": "2026-02-30"}
    Entonces recibe 400 con {"error": "La fecha de devolución no es válida"} y «Portátil 07» sigue sin prestar

  @HU-PRE-02-3 @negativo
  Escenario: HU-PRE-02 criterio 3 (negativo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía el préstamo con {"persona": "Ana Pérez", "devolucion": "15/12/2026"}
    Entonces recibe 400 con {"error": "La fecha de devolución no es válida"} y «Portátil 07» sigue sin prestar
