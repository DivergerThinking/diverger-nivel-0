# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-API-02
Característica: Conectar el inventario de IT a la API
  Como inventario de IT, quiero dar de alta, listar, prestar y devolver equipos con la API del anexo, para mantener sincronizado el inventario de IT sin tener que adaptar su integración.

  @HU-API-02-1 @positivo
  Escenario: HU-API-02 criterio 1 (positivo)
    Dado el inventario con la cuenta de servicio y «Portátil 07» libre
    Cuando pide POST /api/equipos/{id}/prestamo con {"persona": "Ana Pérez", "devolucion": "2099-11-20"}
    Entonces recibe 201 con id, nombre «Portátil 07», prestado true, persona «Ana Pérez» y devolucion «2099-11-20»

  @HU-API-02-2 @positivo
  Escenario: HU-API-02 criterio 2 (positivo)
    Dado el inventario con la cuenta de servicio y «Portátil 07» prestado a Ana Pérez
    Cuando pide POST /api/equipos/{id}/devolucion
    Entonces recibe 200 con id, nombre «Portátil 07» y prestado false

  @HU-API-02-3 @positivo
  Escenario: HU-API-02 criterio 3 (positivo)
    Dado el inventario con la cuenta de servicio y sin ningún equipo «Proyector sala 2»
    Cuando pide POST /api/equipos con {"nombre": "Proyector sala 2"}
    Entonces recibe 201 con id, nombre «Proyector sala 2» y prestado false

  @HU-API-02-4 @negativo
  Escenario: HU-API-02 criterio 4 (negativo)
    Dado el inventario con la cuenta de servicio y «Portátil 07» libre
    Cuando pide POST /api/equipos/{id}/devolucion
    Entonces recibe 409 con {"error": "El equipo no está prestado"}
