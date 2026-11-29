# Glosario

| Término | Definición | Contexto | En el código |
|---|---|---|---|
| Equipo | Un aparato de la oficina que IT presta, con su nombre; por ejemplo, «Portátil 07». | equipos | `Device` |
| Nombre | El texto con el que IT llama a un equipo, sin espacios al principio ni al final. | equipos | `name` |
| Nombre normalizado | El nombre en minúsculas y sin espacios al principio ni al final; dos equipos no pueden compartirlo. | equipos | `normalizedName` |
| Préstamo | El estado de un equipo que está en manos de una persona hasta una fecha de devolución. Un equipo tiene como mucho uno. | equipos | `Loan` |
| Prestado | Si el equipo tiene un préstamo ahora. | equipos | `onLoan` |
| Persona | Quien tiene el equipo prestado, con su nombre como texto. | equipos | `borrower` |
| Fecha de devolución | El día en que la persona tiene que devolver el equipo, como texto `AAAA-MM-DD`. Puede ser un día ya pasado. | equipos | `dueDate` |
| Devolución | Apuntar que un equipo prestado ha vuelto: deja de estar prestado. | equipos | `returnDevice` |
| Técnico de IT | La persona del equipo de IT que usa las pantallas con su cuenta de Google. | equipos | `itTechnician` |
| Inventario de IT | El sistema de IT que llama a la API con una cuenta de servicio. | equipos | `inventoryClient` |
