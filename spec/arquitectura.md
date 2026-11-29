# Arquitectura

## Resumen

La aplicación lleva la lista de los equipos de la oficina y a quién está prestado cada uno. El técnico de IT la usa desde las pantallas en el navegador, con su cuenta de Google, y el inventario de IT se conecta a su API con una cuenta de servicio. Tiene un solo contexto delimitado, «equipos», porque el préstamo es estado del equipo y todo se guarda en el mismo documento.

## Mapa de contextos

```mermaid
flowchart LR
  tecnico[Técnico de IT] --> pantallas[Pantallas web/equipos]
  pantallas --> equipos[Contexto equipos]
  inventario[Inventario de IT] --> equipos
  equipos --> almacen[(Firestore)]
```

No hay dependencias ni eventos entre contextos.

## Despliegue

El golden path de la constitución, sin salirse del stack: un servicio de Cloud Run con Node.js y TypeScript, React para las pantallas, inicio de sesión con Google y Firestore. El contexto vive en `src/equipos`, sus pantallas en `web/equipos` y su contrato en `spec/contextos/equipos/api.openapi.json`.

## Piezas transversales

- **Inicio de sesión.** Lo pone la plantilla: el servidor comprueba en cada petición a `/api` el token de identidad de Google (correo verificado y emitido para el cliente OAuth de la aplicación) y responde 401 `{"error": "Inicia sesión con Google."}` sin él. Vale igual para una persona y para la cuenta de servicio del inventario. No se limita el acceso a las cuentas de IT.
- **Persistencia.** Solo a través del puerto de la plantilla (`lib/datos.ts`), que el servidor pasa al contexto; las colecciones llevan el id del contexto delante.
- **Pantallas.** Con el sistema de diseño de la plantilla (`web/kit/`), sin estilos propios.
- **Contratos primero.** El contrato se escribe y se aprueba antes que el código, y los tipos se generan de él.
- **Un cambio de contrato es una tarea propia y en serie.** Cambiar el contrato que ya usa el inventario o una tarea nunca se hace dentro de otra tarea, y dos cambios de contrato nunca van a la vez. Si el cambio es incompatible, lleva además su ADR.

## Decisiones

- [ADR 0001](../docs/adr/0001-api-fijada-por-el-cliente.md): los contratos siguen la API fijada por el cliente en `intent.md` en lugar de dos convenciones del formato: las rutas no llevan un prefijo propio del contexto (son las del anexo) y los errores son `{"error": "<mensaje>"}` en `application/json`, no RFC 9457.
- [ADR 0002](../docs/adr/0002-un-solo-contexto-equipos.md): un solo contexto, «equipos», con el préstamo como estado del equipo.
- [ADR 0003](../docs/adr/0003-nombre-de-equipo-unico.md): un nombre de equipo no se repite, con un documento por nombre normalizado en una transacción.
- [ADR 0004](../docs/adr/0004-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo, con una transacción sobre el documento del equipo.

No hay decisiones pendientes.

## Supuestos

- [SUPUESTO] El `id` de un equipo es un texto que genera la aplicación; el anexo solo enseña `"id": "…"`.
- [SUPUESTO] El equipo guarda y devuelve el nombre sin los espacios del principio y del final y con sus mayúsculas; el anexo solo dice cuándo dos nombres son el mismo.
- [SUPUESTO] Un nombre que solo tiene espacios cuenta como vacío y recibe «Falta el nombre del equipo».
- [SUPUESTO] Una persona que solo tiene espacios cuenta como vacía y recibe «Faltan la persona o la fecha de devolución».
- [SUPUESTO] Una fecha de devolución con un formato distinto de `AAAA-MM-DD` recibe «La fecha de devolución no es válida»; el anexo solo nombra las fechas que no existen.
- [SUPUESTO] Si faltan la persona o la fecha y además el equipo no existe o ya está prestado, se comprueba primero la entrada (400), después que el equipo existe (404) y por último su estado (409); el anexo no fija el orden.
- [SUPUESTO] Un cuerpo que no es JSON o no es un objeto se trata como si faltaran sus campos, con el mensaje 400 de su operación.
- [SUPUESTO] La lista de equipos sale ordenada por nombre; el anexo no fija el orden.
- [SUPUESTO] No se guarda el historial de préstamos: al devolver, el equipo pierde la persona y la fecha.
- [SUPUESTO] Las pantallas enseñan los mismos mensajes de error que la API y, sin equipos, el texto provisional «Todavía no hay equipos».
- [SUPUESTO] Cualquier cuenta de Google con el correo verificado entra en las pantallas, igual que en la API; no se comprueba el dominio de la empresa.
- [SUPUESTO] El contexto de ejemplo de la plantilla (`spec/contextos/ejemplo/`) no forma parte de la aplicación y no está en el manifiesto.
