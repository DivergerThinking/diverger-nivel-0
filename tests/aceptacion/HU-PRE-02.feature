# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-PRE-02
Característica: Apuntar una devolución
  Como técnico de IT, quiero apuntar que me han devuelto un equipo, para que el equipo vuelva a estar disponible para otro préstamo.

  @HU-PRE-02-1 @positivo
  Escenario: HU-PRE-02 criterio 1 (positivo)
    Dado «Portátil 07» prestado a Ana Pérez
    Cuando apunta la devolución de «Portátil 07»
    Entonces la lista muestra «Portátil 07» como libre y la API responde 200 con prestado false

  @HU-PRE-02-2 @negativo
  Escenario: HU-PRE-02 criterio 2 (negativo)
    Dado «Proyector sala 2» libre
    Cuando apunta la devolución de «Proyector sala 2»
    Entonces ve el error 409 «El equipo no está prestado»

  @HU-PRE-02-3 @negativo
  Escenario: HU-PRE-02 criterio 3 (negativo)
    Dado ningún equipo con id «no-existe»
    Cuando pide POST /api/equipos/no-existe/devolucion
    Entonces recibe 404 con {"error": "No existe el equipo"}
