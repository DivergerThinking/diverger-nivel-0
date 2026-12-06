# Glosario

| Término | Definición | Contexto | En el código |
|---|---|---|---|
| Equipo | Aparato de la oficina que IT presta, identificado por su nombre (por ejemplo «Portátil 07»). | equipos | `Equipment` |
| Nombre normalizado | Nombre del equipo sin espacios al principio ni al final y en minúsculas; dos equipos no comparten nombre normalizado. | equipos | `normalizedName` |
| Préstamo | Entrega de un equipo a una persona con la fecha en que tiene que devolverlo. | prestamos | `Loan` |
| Persona | Texto con el nombre de quien tiene el equipo prestado. | prestamos | `borrower` |
| Fecha de devolución | Fecha `AAAA-MM-DD` en que la persona tiene que devolver el equipo; puede ser pasada. | prestamos | `returnDate` |
| Prestado | Indica si el equipo tiene un préstamo activo. | prestamos | `onLoan` |
| Devolución | Registro de que el equipo ha vuelto y queda libre. | prestamos | `Return` |
| Técnico de IT | Persona de IT que usa las pantallas con su cuenta de Google. | prestamos | `ItTechnician` |
| Inventario de IT | Sistema que usa la API con una cuenta de servicio de Google. | prestamos | `ItInventory` |
