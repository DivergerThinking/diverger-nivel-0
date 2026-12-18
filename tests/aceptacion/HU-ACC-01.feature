# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-01
Característica: Entrar con la cuenta de Google
  Como persona de IT, quiero entrar en la aplicación con mi cuenta de Google de la empresa, para usar la cuenta de Google de la empresa que ya tengo, sin otra contraseña.

  @HU-ACC-01-1 @positivo
  Escenario: HU-ACC-01 criterio 1 (positivo)
    Dado una persona de IT sin sesión iniciada en la pantalla de entrada
    Cuando entra con su cuenta de Google de la empresa
    Entonces deja de ver la pantalla de entrada y ve la cuenta con la que ha entrado

  @HU-ACC-01-2 @negativo
  Escenario: HU-ACC-01 criterio 2 (negativo)
    Dado una petición a GET /api/equipos sin token
    Cuando llega a la aplicación
    Entonces responde 401 con {"error": "Inicia sesión con Google."}
