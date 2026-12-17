# Glosario

| Término | Definición | Contexto | En el código |
|---|---|---|---|
| Equipo | Aparato de la oficina que IT puede prestar, con un nombre único | equipos | `Equipment` |
| Nombre normalizado | Nombre de un equipo sin espacios al principio ni al final y en minúsculas; sirve para saber si dos nombres son el mismo | equipos | `NormalizedName` |
| Reserva de nombre | Registro que impide dar de alta dos equipos con el mismo nombre | equipos | `NameReservation` |
| Préstamo | Entrega de un equipo a una persona hasta una fecha de devolución; existe mientras el equipo no se devuelve | prestamos | `Loan` |
| Persona | Nombre de quien tiene el equipo prestado, en texto libre | prestamos | `Borrower` |
| Fecha de devolución | Día en que la persona tiene que devolver el equipo, como texto `AAAA-MM-DD` | prestamos | `DueDate` |
| Devolución | Apunte de que el equipo ha vuelto a IT; termina el préstamo | prestamos | `Return` |
| Estado del equipo | Un equipo con su préstamo, si lo tiene: si está prestado, a quién y hasta cuándo | prestamos | `EquipmentStatus` |
