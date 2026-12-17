# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-02
Característica: Conectar el inventario de IT a la API
  Como inventario de IT, quiero usar la API del anexo con una cuenta de servicio, para tener los mismos datos que la aplicación sin que nadie los copie a mano.

  @HU-ACC-02-1 @positivo
  Escenario: HU-ACC-02 criterio 1 (positivo)
    Dado el inventario de IT con el token de su cuenta de servicio y el equipo «Portátil 07», que un miembro del equipo de IT prestó desde la pantalla a «Ana Pérez» hasta el 20/11/2099
    Cuando envía `GET /api/equipos`
    Entonces recibe 200 con una lista en la que «Portátil 07» tiene `prestado: true`, `persona` «Ana Pérez» y `devolucion` «2099-11-20»

  @HU-ACC-02-2 @positivo
  Escenario: HU-ACC-02 criterio 2 (positivo)
    Dado el inventario de IT con el token de su cuenta de servicio y el equipo «Portátil 07» sin prestar
    Cuando envía `POST /api/equipos/{id}/prestamo` con el `id` de «Portátil 07» y `{"persona": "Ana Pérez", "devolucion": "2099-11-20"}`
    Entonces recibe 201 y el equipo de IT ve «Portátil 07» como prestado en la lista de la aplicación

  @HU-ACC-02-3 @positivo
  Escenario: HU-ACC-02 criterio 3 (positivo)
    Dado el inventario de IT con el token de su cuenta de servicio y el equipo «Portátil 07» prestado a «Ana Pérez»
    Cuando envía `POST /api/equipos/{id}/devolucion` con el `id` de «Portátil 07»
    Entonces recibe 200 y el equipo de IT ve «Portátil 07» como equipo sin prestar en la lista de la aplicación

  @HU-ACC-02-4 @positivo
  Escenario: HU-ACC-02 criterio 4 (positivo)
    Dado el inventario de IT con el token de su cuenta de servicio y ningún equipo llamado «Proyector sala 2»
    Cuando envía `POST /api/equipos` con `{"nombre": "Proyector sala 2"}`
    Entonces recibe 201 y el equipo de IT ve «Proyector sala 2» en la lista de la aplicación

  @HU-ACC-02-5 @negativo
  Escenario: HU-ACC-02 criterio 5 (negativo)
    Dado el inventario de IT con un token de su cuenta de servicio que caducó hace una hora
    Cuando envía `POST /api/equipos` con `{"nombre": "Portátil 08"}`
    Entonces recibe 401 con `{"error": "Inicia sesión con Google."}` y «Portátil 08» no se guarda
