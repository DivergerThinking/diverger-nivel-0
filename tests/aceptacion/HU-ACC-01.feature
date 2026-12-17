# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-it/backlog.json. No se edita a mano: se regenera.

@HU-ACC-01
Característica: Entrar con la cuenta de Google
  Como técnico de IT, quiero entrar en la aplicación con mi cuenta de Google de la empresa, para empezar a trabajar sin crear ni recordar otra contraseña.

  @HU-ACC-01-1 @positivo
  Escenario: HU-ACC-01 criterio 1 (positivo)
    Dado un técnico de IT sin sesión iniciada, con la cuenta de Google de la empresa «it@example.com» y el correo verificado
    Cuando inicia sesión con esa cuenta de Google
    Entonces ve la lista de equipos

  @HU-ACC-01-2 @negativo
  Escenario: HU-ACC-01 criterio 2 (negativo)
    Dado una persona sin sesión iniciada
    Cuando abre la dirección de la aplicación en el navegador
    Entonces ve «Inicia sesión con Google.» y no ve ningún equipo

  @HU-ACC-01-3 @negativo
  Escenario: HU-ACC-01 criterio 3 (negativo)
    Dado una persona con la cuenta de Google «ana@example.com» y el correo sin verificar
    Cuando inicia sesión con esa cuenta de Google
    Entonces ve «Inicia sesión con Google.» y no ve ningún equipo
