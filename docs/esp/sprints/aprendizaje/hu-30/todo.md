# Seguimiento de HU-30

- [x] La integración recibió 404 antes de añadir las rutas. Se verificaron
  el 403 para el agremiado y el instructor ajeno, el motivo obligatorio,
  los datos de auditoría y el consumo de un solo intento por autorización.
- [x] Se probaron solicitudes concurrentes y repetidas. Al permitir un
  contador desactualizado, la prueba detectó un 201 en lugar de 409. Al
  restaurar la validación pasaron los 10 casos de evaluaciones.
- [x] Vitest detectó que un resultado abierto conservaba el contador anterior.
  Se corrigió la actualización del saldo. El recorrido de HU-30 falló sin el
  formulario y pasó con ambos roles en Chromium con API real. También pasó
  HU-19 hasta la verificación del certificado.
- [x] Pasaron las 621 pruebas de integración, 840 del backend, 222 de Vitest
  y 8 del servidor frontend. Pasaron los tipos de backend, frontend y E2E.
  El lint del frontend terminó con tres advertencias en archivos sin cambios.
- [ ] Aplicar `npm run migrate` en el entorno de destino. La migración 0062
  se comprobó en bases de prueba aisladas.
- [ ] Build manual a cargo del usuario.
