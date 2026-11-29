# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-EQU-03
Característica: Ver los equipos y a quién están prestados
  Como técnico de IT, quiero ver la lista de equipos con los que están prestados, a quién y hasta cuándo, para saber qué equipos quedan libres sin consultar la hoja de cálculo.

  @HU-EQU-03-1 @positivo
  Escenario: HU-EQU-03 criterio 1 (positivo)
    Dado un técnico de IT con la sesión iniciada, «Portátil 07» prestado a «Ana Pérez» hasta el 2026-12-15 y «Proyector sala 2» sin prestar
    Cuando abre la lista de equipos
    Entonces ve «Portátil 07» como prestado a «Ana Pérez» hasta el 15 de diciembre de 2026 y «Proyector sala 2» como no prestado

  @HU-EQU-03-2 @positivo
  Escenario: HU-EQU-03 criterio 2 (positivo)
    Dado el inventario de IT con un token válido, «Portátil 07» prestado a «Ana Pérez» hasta el 2026-12-15 y «Proyector sala 2» sin prestar
    Cuando envía GET /api/equipos
    Entonces recibe 200 con dos equipos: «Portátil 07» con "prestado": true, "persona": "Ana Pérez" y "devolucion": "2026-12-15", y «Proyector sala 2» con "prestado": false, sin persona ni devolucion

  @HU-EQU-03-3 @negativo
  Escenario: HU-EQU-03 criterio 3 (negativo)
    Dado un técnico de IT con la sesión iniciada y una lista sin equipos
    Cuando abre la lista de equipos
    Entonces ve «Todavía no hay equipos» y ningún equipo figura como prestado
