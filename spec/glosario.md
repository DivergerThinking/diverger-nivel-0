# Glosario

| Término | Definición | Contexto | En el código |
|---|---|---|---|
| Equipo | Un aparato de la oficina que IT puede prestar, identificado por su nombre. | equipos | `Equipment` |
| Nombre del equipo | Texto con el que IT identifica un equipo; único sin distinguir mayúsculas ni espacios en los extremos. | equipos | `name` |
| Nombre normalizado | El nombre sin espacios al principio ni al final y en minúsculas; con él se comparan los nombres. | equipos | `normalizedName` |
| Préstamo | El hecho de que un equipo está en manos de una persona hasta una fecha de devolución. | prestamos | `Loan` |
| Persona | Quien tiene prestado un equipo, escrita como IT la apunta. | prestamos | `borrower` |
| Fecha de devolución | Día en que la persona tiene que devolver el equipo, en formato AAAA-MM-DD. | prestamos | `returnDate` |
| Devolución | El acto de apuntar que el equipo ha vuelto, que termina su préstamo. | prestamos | `return` |
| Prestado | Si un equipo tiene ahora un préstamo. | prestamos | `onLoan` |
| Inventario de IT | El sistema de IT que usa la API con una cuenta de servicio. | prestamos | `itInventory` |
