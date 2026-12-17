# Glosario

| Término | Definición | Contexto | En el código |
|---|---|---|---|
| Equipo | Aparato de la oficina que IT presta, con un id y un nombre | equipos | `Equipment` |
| Nombre normalizado | El nombre de un equipo en minúsculas y sin espacios al principio ni al final; sirve para saber si dos nombres son el mismo | equipos | `normalizedName` |
| Reserva de nombre | Registro que impide que dos equipos tengan el mismo nombre normalizado | equipos | `NameReservation` |
| Préstamo | Entrega en curso de un equipo a una persona, hasta una fecha de devolución | prestamos | `Loan` |
| Persona | Nombre de quien tiene el equipo prestado, como texto libre | prestamos | `borrower` |
| Fecha de devolución | Día en que la persona tiene que devolver el equipo, con el formato `AAAA-MM-DD` | prestamos | `dueDate` |
| Devolución | Fin de un préstamo: el equipo vuelve a estar sin prestar | prestamos | `returnEquipment` |
| Estado del equipo | Un equipo con su situación: sin prestar, o prestado con su persona y su fecha de devolución | prestamos | `EquipmentStatus` |
| Inventario de IT | Sistema de IT que usa la API con una cuenta de servicio de Google | equipos, prestamos | `inventory` |

Los campos de la API (`nombre`, `prestado`, `persona`, `devolucion`) los fijó el cliente y van en el código tal como están en el contrato.
