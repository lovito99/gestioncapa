# HU-28 Recuperar contraseña y editar perfil

HU-28, SCRUM-15, permite recuperar el acceso al buzón registrado y editar
los datos de contacto desde **Mi perfil**.

- La solicitud de recuperación responde de forma uniforme. Un correo a una
  cuenta activa con contraseña local contiene un enlace de 30 minutos y un solo
  uso. Las cuentas que acceden solo con Google conservan ese acceso.
- La confirmación por POST cambia la contraseña con bcrypt, invalida los enlaces
  y las sesiones anteriores y permite entrar de nuevo con la nueva clave.
- El perfil muestra nombre, DNI, correo y celular. El usuario puede guardar su
  celular. Cambiar el correo requiere confirmar el buzón nuevo y, si la cuenta
  tiene contraseña, acreditar la actual al solicitar el cambio. El correo previo
  sigue vigente hasta la confirmación. El correo es único para el sistema.
- El administrador conserva la gestión del nombre y puede corregir el DNI en
  Usuarios del CPPP. El perfil propio rechaza campos de identidad y rol.
- Se reutilizan el remitente, SMTP con TLS y el origen validado
  `FRONTEND_URL`. La recuperación asistida sigue disponible si no llega el
  correo. Los tokens de los enlaces viajan en el fragmento, se canjean por POST
  y en PostgreSQL solo se conserva su huella SHA-256. Hay límites en Redis
  por IP, destinatario y perfil.
- El administrador inicial conserva su identidad al cambiar de correo. El
  arranque y la semilla reutilizan esa cuenta una vez identificada.

Fastify, Zod, PostgreSQL, Redis y React. Verificar en base aislada con
`npm run typecheck`, `npm test` e integración. Usar envío de prueba y el
flujo del navegador. La migración y el build de despliegue son manuales.

## Puesta en servicio

Aplica `npm run migrate` en la base del entorno antes de iniciar el backend
nuevo. Configura `FRONTEND_URL` con el origen público HTTPS y habilita el
transporte con `correoHabilitado=true`, `correoRemitente`, `correoServidor` y
las credenciales SMTP del entorno. Comprueba la entrega con una cuenta de
prueba. Con SMTP deshabilitado, la solicitud de recuperación conserva su
respuesta pública y la pantalla ofrece el canal asistido del CPPP.

[Guía de recuperación de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
