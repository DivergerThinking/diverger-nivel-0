# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Ver los equipos de la oficina
  Como miembro del equipo de IT, quiero ver la lista de todos los equipos de la oficina, para saber qué puedo prestar sin consultar la hoja de cálculo.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado un miembro del equipo de IT con sesión iniciada y los equipos «Portátil 07» y «Proyector sala 2» sin prestar
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» y «Proyector sala 2», los dos como equipos sin prestar

  @HU-EQU-02-2 @positivo
  Escenario: HU-EQU-02 criterio 2 (positivo)
    Dado el inventario de IT con un token válido y el equipo «Portátil 07» sin prestar
    Cuando envía `GET /api/equipos`
    Entonces la respuesta es 200 con una lista en la que «Portátil 07» tiene `id`, `nombre` y `prestado: false`, sin `persona` ni `devolucion`

  @HU-EQU-02-3 @negativo
  Escenario: HU-EQU-02 criterio 3 (negativo)
    Dado un miembro del equipo de IT con sesión iniciada y ningún equipo dado de alta
    Cuando abre la lista de equipos
    Entonces ve la lista sin ningún equipo y la opción de dar de alta uno
