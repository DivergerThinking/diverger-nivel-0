# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-oficina/backlog.json. No se edita a mano: se regenera.

@HU-ACC-01
Característica: Entrar con la cuenta de Google de la empresa
  Como técnico de IT, quiero entrar en la aplicación con mi cuenta de Google de la empresa, para no tener que recordar otra contraseña para apuntar un préstamo.

  @HU-ACC-01-1 @positivo
  Escenario: HU-ACC-01 criterio 1 (positivo)
    Dado un técnico de IT sin la sesión iniciada, con la cuenta de Google «ana@example.com»
    Cuando inicia sesión con Google con esa cuenta
    Entonces ve la lista de equipos

  @HU-ACC-01-2 @negativo
  Escenario: HU-ACC-01 criterio 2 (negativo)
    Dado una persona sin la sesión iniciada
    Cuando abre la lista de equipos en el navegador
    Entonces ve «Inicia sesión con Google.» y no ve ningún equipo
