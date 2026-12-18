# Seguimiento de HU-63

- [x] Reproducir el listado genérico y la ausencia de auditoría en HU-62.
- [x] Separar permisos, consultas y formatos de sesión y curso.
- [x] Verificar los cuatro medios automáticos, el pase manual, las correcciones,
  el tope de justificaciones, la omisión de canceladas y los casos sin datos.
- [x] Probar en PostgreSQL y Redis desechables y repetir la migración sin pendientes.
- [x] Revisar las descargas reales con instructor a 360 px y administrador
  a 1280 px. Comprobar los ocho registros de auditoría y los nombres de archivo.
- [x] Comprobar TypeScript de backend, frontend y E2E, Oxlint en archivos
  modificados y `git diff --check`.
- [ ] Aplicar `0069-descargasAsistencia.sql` en destino después de 0068.
- [ ] Verificar que el entorno tenga activa la interfaz de HU-62,
  ejecutar el build manual y confirmar el CI al publicar.

## Verificación local

Los primeros casos de integración detectaron nombres de archivo genéricos
y la falta de una tabla para registrar las descargas. Después de la implementación
pasaron los 14 casos de asistencia de sesión y reportes. Las 65 pruebas de
cobertura del módulo de asistencia alcanzaron 99,84 % en líneas, 96,56 % en
ramas y 100 % en funciones.

Se abrieron ambos Excel con LibreOffice Calc y se revisaron los PDF de sesión
y curso con 40 inscritos sintéticos y siete sesiones. La planilla conserva
un porcentaje numérico en Excel y repite los datos personales enmascarados y
el porcentaje en cada bloque de hasta cinco sesiones del PDF. Se comprobó
la disposición móvil mediante emulación en Playwright.

Pasaron 946 pruebas unitarias del backend, 275 del frontend y 8 del servidor
web. La suite completa de integración pasó con 703 casos antes de añadir la
prueba de asignación independiente y tope configurable, incluida después en
la repetición de 14 casos. En Playwright pasaron tres pruebas con API real
(HU-63 y HU-35) y cuatro de regresión en demo (HU-62 y NAV-01).
