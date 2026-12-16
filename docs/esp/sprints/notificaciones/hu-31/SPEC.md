# HU-31 · Notificaciones dentro de la plataforma

Cada usuario autenticado consulta sus propios avisos en la campana del
encabezado, en móvil y escritorio. El contador muestra los pendientes de
lectura. Abrir el panel mantiene los avisos sin leer.

- Una reserva pendiente, inscripción en un curso o clase, resultado de pago,
  cambio de sesión o emisión, corrección o anulación de certificado crea un
  aviso para su titular o inscritos.
- El aviso se guarda en la transacción del evento. Un reintento no duplica
  el aviso. No se generan avisos retroactivos ni se depende del envío SMTP.
- Al abrir un aviso se registra la primera lectura y se navega al curso,
  pago, sesión o certificados. Si falla la lectura se permite reintentar.
- La API limita consulta y lectura al usuario autenticado, sin exponer datos
  de correo, documentos ni referencias de pago.
