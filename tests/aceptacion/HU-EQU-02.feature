# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-EQU-02
Característica: Ver qué equipos están prestados
  Como persona de IT, quiero ver la lista de equipos con quién tiene cada uno prestado y hasta cuándo, para no dar por libre un equipo que está prestado.

  @HU-EQU-02-1 @positivo
  Escenario: HU-EQU-02 criterio 1 (positivo)
    Dado el equipo «Portátil 07» prestado a Ana Pérez hasta el 2099-11-20 y el equipo «Proyector sala 2» libre
    Cuando una persona de IT abre la lista de equipos
    Entonces ve «Portátil 07» prestado a Ana Pérez hasta el 2099-11-20 y «Proyector sala 2» libre

  @HU-EQU-02-2 @positivo
  Escenario: HU-EQU-02 criterio 2 (positivo)
    Dado el equipo «Proyector sala 2» libre
    Cuando el inventario pide GET /api/equipos
    Entonces el equipo viene con prestado false y sin los campos persona ni devolucion

  @HU-EQU-02-3 @negativo
  Escenario: HU-EQU-02 criterio 3 (negativo)
    Dado una petición a GET /api/equipos con un token caducado
    Cuando llega a la aplicación
    Entonces responde 401 con {"error": "Inicia sesión con Google."} y no devuelve ningún equipo
