# Arquitectura

## Resumen

La aplicación guarda los equipos de la oficina y a quién ha prestado IT cada uno. La usan el equipo de IT, desde las pantallas, y el inventario de IT, desde la API. Las dos vías usan las mismas rutas y las mismas reglas.

Tiene dos contextos:

- **Equipos:** guarda los equipos y garantiza que sus nombres no se repiten.
- **Préstamos:** apunta préstamos y devoluciones y responde qué equipos hay y cuáles están prestados.

## Mapa de contextos

```mermaid
flowchart LR
  IT[Equipo de IT] --> pantallas[Pantallas]
  pantallas --> equipos[Equipos]
  pantallas --> prestamos[Préstamos]
  inventario[Inventario de IT] --> equipos
  inventario --> prestamos
  prestamos -->|lista de equipos y equipo por id| equipos
```

No hay eventos entre contextos.

## Despliegue

El golden path de la constitución: un servicio de Cloud Run con Node.js y TypeScript sirve la API y las pantallas de React. Cada contexto es un módulo en `src/<id>` con sus pantallas en `web/<id>`. Los datos están en Firestore. Despliega el pipeline.

## Piezas comunes

- **Inicio de sesión:** la plantilla verifica en cada petición a `/api` el token de identidad de Google: que sea válido, que tenga el correo verificado y que se haya emitido para el cliente OAuth de la aplicación. Vale para una persona y para una cuenta de servicio. Las cuentas de servicio que entran son las del proyecto de la aplicación y las de `cuentas_de_servicio` en `infra/staging.tfvars`; ningún contexto tiene su propia lista.
- **Persistencia:** cada contexto recibe el puerto `lib/datos.ts` y escribe solo en sus colecciones. No hay transacciones que crucen contextos.
- **Pantallas:** usan solo el sistema de diseño de `web/kit/` y llevan las marcas del contrato de pantallas.
- **Contratos primero:** el contrato se escribe y se aprueba antes que el código, y los tipos se generan de él.

Un cambio de contrato es una tarea propia y en serie.

## Decisiones

- [ADR 0001](../docs/adr/0001-nombre-de-equipo-unico.md): no hay dos equipos con el mismo nombre, con un documento de reserva por nombre.
- [ADR 0002](../docs/adr/0002-un-prestamo-activo-por-equipo.md): un equipo tiene como mucho un préstamo activo, con un documento por equipo prestado.
- [ADR 0003](../docs/adr/0003-api-fijada-por-el-cliente.md): los contratos siguen la API fijada por el cliente en `intent.md` en lugar de dos convenciones del formato: el prefijo `/api/<contexto>/` de las rutas y los errores en `application/problem+json` (RFC 9457).

No hay decisiones pendientes.

## Supuestos

- [SUPUESTO] Un nombre de equipo, una persona o una fecha que solo tienen espacios cuentan como vacíos. Lo mismo vale si el dato no es un texto o si la petición no lleva cuerpo.
- [SUPUESTO] El nombre del equipo se guarda y se devuelve sin los espacios del principio y del final.
- [SUPUESTO] Si una petición de préstamo tiene varios errores, se responde el primero en este orden: datos que faltan, fecha no válida, equipo que no existe y equipo ya prestado. El anexo no fija el orden.
- [SUPUESTO] La lista de equipos va ordenada por nombre. El anexo no fija el orden.
- [SUPUESTO] El id de un equipo es un UUID. El anexo solo dice que hay un `id`.
- [SUPUESTO] Al devolver un equipo se borra su préstamo: no se guarda historial.
- [SUPUESTO] No hay una longitud máxima para el nombre del equipo ni para el de la persona. El anexo no define ningún error por longitud.
- [SUPUESTO] Ni las pantallas ni la API comprueban que la cuenta sea del equipo de IT. El cliente OAuth es de audiencia interna, según `lib/auth.ts`, así que solo entran personas de la empresa.
- [SUPUESTO] La pantalla que se ve al entrar es la lista, «Equipos». La plantilla abre la primera pantalla cuya comprobación responde: la lista no tiene ninguna, y «Alta de equipos» espera a que responda la lectura de equipos. Si esa lectura falla, el alta no sale en el menú.
