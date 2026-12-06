# Arquitectura: Préstamo de equipos de la oficina

## Resumen

Aplicación para que IT registre los equipos de la oficina, a quién presta cada uno y hasta cuándo, y cuándo se devuelve. El inventario de IT usa la misma API con una cuenta de servicio. Se divide en dos contextos: «Equipos», que da de alta los equipos, y «Préstamos», que registra préstamos y devoluciones y lista los equipos con su estado.

## Mapa de contextos

```mermaid
flowchart LR
  prestamos[Préstamos] -->|consulta equipos| equipos[Equipos]
```

## Despliegue

Golden path de la constitución: un servicio de Cloud Run con un módulo por contexto (`src/equipos`, `src/prestamos`), pantallas en React (`web/equipos`, `web/prestamos`) con el sistema de diseño de la plantilla, inicio de sesión con Google y Firestore a través del puerto de persistencia `lib/datos.ts`.

## Piezas transversales

- **Inicio de sesión:** toda ruta exige un token de identidad de Google con el correo verificado y emitido para el cliente OAuth de la aplicación, de una persona o de una cuenta de servicio. Sin él responde 401 `{"error": "Inicia sesión con Google."}`. Por ahora no se limita el acceso a las cuentas de IT.
- **Persistencia:** cada contexto escribe solo en sus colecciones; «Préstamos» lee los equipos por el `index.ts` de «Equipos».
- **Contratos primero:** el contrato se escribe y se aprueba antes que el código. Un cambio de contrato es una tarea propia y en serie.

## Decisiones

- [ADR 0001](../docs/adr/0001-api-fijada-por-el-inventario.md): los contratos siguen la API fijada por el cliente en `intent.md` en lugar de las convenciones del formato: las rutas no llevan el prefijo `/api/<id>/` (las de «Préstamos» cuelgan de `/api/equipos`) y los errores son `{"error": "<mensaje>"}` en `application/json`, no RFC 9457.
- [ADR 0002](../docs/adr/0002-nombre-de-equipo-unico.md): el nombre de un equipo no se repite gracias a un documento por nombre normalizado.
- [ADR 0003](../docs/adr/0003-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo, con un documento de id fijo por equipo.

No hay decisiones pendientes.

## Supuestos

- [SUPUESTO] La lista de equipos (`GET /api/equipos`) vive en «Préstamos», porque muestra el estado de préstamo; «Equipos» solo da de alta.
- [SUPUESTO] La lista se ordena por nombre; el cliente no fija el orden.
- [SUPUESTO] El `id` de un equipo es un identificador opaco generado por Firestore; el anexo lo muestra como «…».
- [SUPUESTO] Tras devolver un equipo, la respuesta 200 no incluye `persona` ni `devolucion`.
