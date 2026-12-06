# language: es
# Generado por Diverger desde .diverger/prestamo-de-equipos-de-la-oficina/backlog.json. No se edita a mano: se regenera.

@HU-API-01
Característica: Entrar en las pantallas con la cuenta de Google
  Como técnico de IT, quiero entrar en la aplicación con mi cuenta de Google de la empresa, para que solo quien tiene una identidad de Google verificada consulte y cambie los préstamos.

  @HU-API-01-1 @positivo
  Escenario: HU-API-01 criterio 1 (positivo)
    Dado un técnico de IT con una cuenta de Google de correo verificado
    Cuando inicia sesión con Google en la aplicación
    Entonces ve la lista de equipos

  @HU-API-01-2 @negativo
  Escenario: HU-API-01 criterio 2 (negativo)
    Dado un técnico de IT sin sesión iniciada
    Cuando abre la lista de equipos
    Entonces no ve ningún equipo y se le pide iniciar sesión con Google
