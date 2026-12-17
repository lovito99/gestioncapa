# Seguimiento de HU-65

- [x] Alta, edición, inscripción dentro de plazo y cierre automático.
- [x] Inscripción tardía con control de acceso, auditoría, cupo, cobro y correo.
- [x] Asistencia, justificaciones, pruebas y documentación.
- [x] Playwright con API real y datos sintéticos a 360 px para los tres roles.
- [ ] Aplicar la migración 0066 en destino y comprobar el envío SMTP real.
- [ ] Ejecutar el build manual. Revisar si el entorno desactivó explícitamente
  `VITE_INSCRIPCION_TARDIA` o `VITE_CIERRE_INSCRIPCIONES` antes de compilar.

## Verificación local

Pasaron 890 pruebas de backend, 270 de frontend y servidor, 658 de integración
con PostgreSQL y Redis aislados y cuatro recorridos Playwright con API real
(inscripción tardía, pago previo, pago en línea con checkout simulado y transferencia).
También pasaron TypeScript de los dos espacios de trabajo y E2E, Oxlint sobre
los archivos TypeScript modificados y `git diff --check`. Para el correo se
comprobó la cola de confirmación en altas gratuitas y después del pago previo.
