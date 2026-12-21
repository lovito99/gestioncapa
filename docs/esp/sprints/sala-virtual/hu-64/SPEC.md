# HU-64 · Ingreso a la sala virtual

El instructor asignado y el administrador entran como anfitriones. En una
sesión iniciada, los inscritos vigentes entran directamente con su cuenta.
El anfitrión puede elegir `INVITADOS` (predeterminado) o `TODOS` antes de
iniciar. Con `TODOS` también debe admitir a los inscritos.

El [contrato de invitados](../../../contratoFigmaDiciembre.md) permite generar
un enlace por persona. Se puede consultar desde la programación y canjear
una sola vez durante la sesión. El invitado siempre espera admisión o rechazo.
Su identidad separada queda fuera de asistencia y constancias (HU-62).
Se conserva el aviso de grabación de [HU-26](../../../sesionesVirtuales.md).

Solo la última conexión de cada cuenta permanece en la sala. Prosody debe
rechazar accesos sin autorización, incluso con un JWT previo al retiro o
al cierre. En escritorio y móvil se muestran únicamente solicitudes pendientes
de invitados en el modo predeterminado.

Se mantienen las capas de reuniones en backend/src, las páginas de reuniones en
frontend/src y el preparador de infraestructura/jitsi. Usar camelCase, por
ejemplo `salaEspera`, y conservar los contratos externos. Verificar con
`npm test`, `npm run typecheck`, pruebas de integración en una base aislada
y Chromium con Jitsi. Build y publicación manuales.
