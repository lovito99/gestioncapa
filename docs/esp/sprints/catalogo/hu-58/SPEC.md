# HU-58 · Compartir un curso por Facebook y por correo

SCRUM-238 · Reunión con el CPPP del 18/11/2026.

Como agremiado o administrador quiero difundir un curso publicado por Facebook
o correo desde el mismo botón «Compartir» de HU-40.

## Criterios de aceptación

- Facebook abre el compositor con el enlace público absoluto `/c/:id`.
  La ficha pública ofrece los metadatos Open Graph de HU-51 para la vista previa.
- Correo abre un borrador sin destinatarios. El asunto contiene el nombre del
  curso y el cuerpo incluye ese nombre y el enlace corto.
- WhatsApp y «Copiar» conservan el mismo enlace. Si el curso deja de estar
  publicado, al reabrir el diálogo se muestra el error sin ofrecer enlaces.

La persona decide si publica o envía el mensaje. La vista previa de Facebook
requiere que su servicio pueda consultar la ficha y la portada sin iniciar sesión.
