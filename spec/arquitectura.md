# Arquitectura

## Resumen

La aplicación guarda los equipos de la oficina y apunta a quién se presta cada uno y hasta cuándo. La usan el equipo de IT, desde las pantallas, y el inventario de IT, por la API. Tiene dos contextos:

- **Equipos** da de alta los equipos y garantiza que su nombre es único.
- **Préstamos** apunta préstamos y devoluciones, y enseña el estado de cada equipo.

## Mapa de contextos

```mermaid
flowchart LR
  pantallas[Pantallas de IT] --> prestamos[Préstamos]
  pantallas --> equipos[Equipos]
  inventario[Inventario de IT] --> prestamos
  inventario --> equipos
  prestamos -->|listarEquipos, obtenerEquipo| equipos
```

Préstamos llama a Equipos dentro del mismo proceso, a través de su `index.ts`. No hay eventos.

## Despliegue

Golden path de la constitución: un servicio de Cloud Run con Node.js y TypeScript, un módulo por contexto en `src/`, las pantallas en React en `web/`, inicio de sesión con Google y Firestore. Despliega el pipeline.

## Piezas comunes

- **Inicio de sesión.** El servidor (`app/server.ts`) comprueba el token de Google en todas las rutas de los contextos antes de llegar a ellos, con `lib/auth.ts`: correo verificado y emitido para el cliente OAuth de la aplicación. Sirve igual para una persona que para una cuenta de servicio. Los contextos no repiten esa comprobación.
- **Entrada a la aplicación.** `web/App.tsx`, de la plantilla, enseña el botón de Google. Tiene que enseñar también «Inicia sesión con Google.» mientras no haya una sesión válida, también cuando el correo no está verificado.
- **Persistencia.** Cada contexto usa solo sus colecciones, a través del puerto `lib/datos.ts`. No hay transacciones entre contextos.
- **Contratos primero.** El contrato se escribe y se aprueba antes que el código, y los tipos se generan de él.
- Un cambio de contrato es una tarea propia y en serie.

## Decisiones

- [ADR 0001](../docs/adr/0001-nombre-de-equipo-unico.md): dos equipos no comparten nombre, con un documento de reserva por nombre.
- [ADR 0002](../docs/adr/0002-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo, con un documento por equipo prestado.
- [ADR 0003](../docs/adr/0003-api-fijada-por-el-cliente.md): los contratos siguen la API fijada por el cliente en `intent.md` en lugar de dos convenciones del formato: el prefijo `/api/<contexto>/` de las rutas y los errores RFC 9457.

No queda ninguna decisión pendiente.

## Supuestos

- [SUPUESTO] El nombre del equipo y la persona se guardan sin los espacios del principio y del final. Un texto con solo espacios cuenta como vacío.
- [SUPUESTO] Al prestar se comprueba primero que estén la persona y la fecha, después que la fecha exista, después que exista el equipo y por último que no esté prestado. La API del cliente no fija el orden.
- [SUPUESTO] La lista de equipos va ordenada por nombre. La API del cliente no fija el orden.
- [SUPUESTO] La pantalla pide la fecha como texto `AAAA-MM-DD`: con un selector de fechas no se podría escribir una fecha que no existe ni ver su mensaje.
- [SUPUESTO] Entra cualquier cuenta que admita el cliente OAuth, sin comprobar que sea de IT, como dice la petición por ahora.
- [SUPUESTO] No se guarda el historial de préstamos ni se editan o borran equipos.
