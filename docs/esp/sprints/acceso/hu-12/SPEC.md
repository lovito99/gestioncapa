# HU-12 Panel de inicio por rol

Al iniciar sesión sin un destino explícito, cada persona llega a su panel en `/inicio`.
Se conservan los destinos de curso y de asistencia. El encabezado lleva al
inicio de su rol y los accesos de gestión siguen disponibles. El estado del
sistema sigue en `/admin`.

| Rol | Datos del panel |
|---|---|
| Agremiado | Cursos con inscripción en curso y acceso vigente. Próximas sesiones en las que está inscrito, incluidas las independientes. Obligaciones de curso vigentes y de constancia retenida pendientes. Certificados válidos emitidos en los últimos 30 días. |
| Instructor | Sesiones programadas asignadas para el día de Lima, incluidas las que ya terminaron, con total y nombres de inscritos. |
| Administrador | Cursos publicados vigentes, inscripciones por curso registradas en el día de Lima, transferencias declaradas pendientes de revisión y próximas sesiones programadas. |

Las próximas sesiones incluyen las que ya iniciaron y aún no terminan.
El panel muestra una selección ordenada de hasta ocho registros por bloque y
el total correspondiente. El instructor ve hasta diez nombres por sesión y
puede abrir la lista completa de asistencia.

`GET /api/inicio` exige sesión válida. El servidor elige la respuesta por el rol
actual y usa el ID autenticado para los datos personales. La respuesta es
privada, sin caché y carece de DNI, correo y datos de vouchers.

Fastify y PostgreSQL alimentan una consulta de resumen consumida por React.
Los handlers MSW reproducen el recorrido en modo demo. Verificar permisos,
datos, fechas, estados, paneles vacíos y navegación. Tipos y pruebas se ejecutan
sin build. El build se ejecuta manualmente.
