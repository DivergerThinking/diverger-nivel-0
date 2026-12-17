# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-01
Característica: Entrar con la cuenta de Google
  Como persona del equipo de IT, quiero entrar en la aplicación con mi cuenta de Google de la empresa, para consultar los préstamos sin recordar otra contraseña.

  @HU-ACC-01-1 @positivo
  Escenario: HU-ACC-01 criterio 1 (positivo)
    Dado una persona del equipo de IT sin sesión iniciada, con la cuenta de Google «it@example.com» y el correo verificado
    Cuando inicia sesión con Google
    Entonces ve la pantalla de equipos con su sesión iniciada como «it@example.com»

  @HU-ACC-01-2 @negativo
  Escenario: HU-ACC-01 criterio 2 (negativo)
    Dado una persona sin sesión iniciada
    Cuando abre la dirección de la pantalla de equipos
    Entonces ve «Inicia sesión con Google.» y no ve ningún equipo
