# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-API-03
Característica: Acceder a la API con la cuenta de servicio
  Como inventario de IT, quiero llamar a la API con el token de identidad de su cuenta de servicio, para que solo clientes con una identidad de Google verificada lean o cambien los préstamos.

  @HU-API-03-1 @positivo
  Escenario: HU-API-03 criterio 1 (positivo)
    Dado la cuenta de servicio del inventario con un token de identidad emitido para el cliente OAuth de la aplicación
    Cuando pide GET /api/equipos
    Entonces recibe 200 con la lista de equipos

  @HU-API-03-2 @negativo
  Escenario: HU-API-03 criterio 2 (negativo)
    Dado una petición sin token
    Cuando pide GET /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}

  @HU-API-03-3 @negativo
  Escenario: HU-API-03 criterio 3 (negativo)
    Dado un token de Google emitido para otro cliente OAuth
    Cuando pide POST /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}

  @HU-API-03-4 @negativo
  Escenario: HU-API-03 criterio 4 (negativo)
    Dado un token de Google con el correo sin verificar
    Cuando pide GET /api/equipos
    Entonces recibe 401 con {"error": "Inicia sesión con Google."}
