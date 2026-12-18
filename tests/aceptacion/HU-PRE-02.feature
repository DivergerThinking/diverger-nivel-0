# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Apuntar una devolución
  Como persona de IT, quiero apuntar la devolución de un equipo prestado, para que el equipo vuelva a aparecer libre para el siguiente préstamo.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado el equipo «Portátil 07» prestado a Ana Pérez
    Cuando una persona de IT apunta su devolución
    Entonces el equipo aparece libre y la API responde 200 con prestado false

  @HU-PRE-02-2 @negativo
  Escenario: HU-PRE-02 criterio 2 (negativo)
    Dado el equipo «Proyector sala 2» libre
    Cuando una persona de IT apunta su devolución
    Entonces ve el mensaje «El equipo no está prestado» y la API responde 409

  @HU-PRE-02-3 @negativo
  Escenario: HU-PRE-02 criterio 3 (negativo)
    Dado ningún equipo con id «no-existe»
    Cuando el inventario pide POST /api/equipos/no-existe/devolucion
    Entonces la API responde 404 con {"error": "No existe el equipo"}
