# Arquitectura

## Resumen

La aplicación lleva la lista de los equipos de la oficina y sus préstamos. IT la usa desde el navegador y el inventario de IT, desde la API. Se divide en dos contextos: «Equipos», que da de alta los equipos, y «Préstamos», que apunta préstamos y devoluciones y enseña cada equipo con su estado.

## Mapa de contextos

```mermaid
flowchart LR
  prestamos[Préstamos] -->|listarEquipos, obtenerEquipo| equipos[Equipos]
```

## Despliegue

El golden path de la constitución: un servicio de Cloud Run con un módulo por contexto (`src/equipos`, `src/prestamos`), inicio de sesión con Google y Firestore a través del puerto de persistencia.

## Piezas transversales

- Inicio de sesión: el control de sesión común de la plantilla comprueba el token de identidad de Google en todas las rutas y responde 401 con «Inicia sesión con Google.». Acepta también las cuentas de servicio del proyecto y las de `cuentas_de_servicio` de `infra/staging.tfvars`.
- Persistencia: cada contexto escribe solo en sus colecciones (`equipos`, `prestamos`) y usa el `index.ts` del otro, sin transacciones entre contextos.
- Contratos primero: el contrato se escribe y se aprueba antes que el código.
- Un cambio de contrato es una tarea propia y en serie.

## Decisiones

- [ADR 0001](../docs/adr/0001-api-fijada-por-el-cliente.md): los contratos siguen la API fijada por el cliente en `intent.md` y no las convenciones del formato: sin el prefijo `/api/<contexto>/` (todas las rutas cuelgan de `/api/equipos`) y con errores `{"error": "<mensaje>"}` en `application/json` en lugar de RFC 9457. `GET /api/equipos` y las rutas de préstamo y devolución son de «Préstamos»; `POST /api/equipos`, de «Equipos».
- [ADR 0002](../docs/adr/0002-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo.
- [ADR 0003](../docs/adr/0003-nombre-de-equipo-unico.md): el nombre de un equipo es único.

## Supuestos

- [SUPUESTO] El id de un equipo es su nombre normalizado; la API del cliente solo dice que es un texto.
- [SUPUESTO] El listado de equipos lo da «Préstamos», que compone los equipos de «Equipos» con sus préstamos activos, para que «Equipos» no dependa de «Préstamos».
- [SUPUESTO] La sesión de la persona de IT y el mensaje sin sesión los da la plantilla (`web/App.tsx`, que saluda con el nombre de la persona), sin pantalla propia.
- [SUPUESTO] No hay historial de préstamos: la devolución borra el préstamo activo.
