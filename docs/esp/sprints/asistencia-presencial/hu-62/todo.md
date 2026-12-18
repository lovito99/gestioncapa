# Seguimiento de HU-62

- [x] Reproducir la ausencia de la API. La primera consulta devolvió 404.
- [x] Aplicar la migración en PostgreSQL aislado y verificar el orden 0066, 0067,
  0068 con la migración de invitados de la referencia local `origin/main`.
  Al repetir la operación quedaron cero migraciones pendientes.
- [x] Verificar permisos, bloqueo, auditoría, conservación de marcas, tamaño de
  archivos, vencimiento de descarga y purga.
- [x] Probar requisitos, tope, historial, reportes y pantalla en escritorio y móvil.
- [x] Comprobar TypeScript de ambos espacios y E2E, Oxlint en archivos modificados
  y `git diff --check`.
- [ ] Incorporar las migraciones en orden en el entorno de destino. El ejecutor
  rechaza aplicar 0067 después de 0068.
- [ ] Revisar si el entorno conserva `VITE_ASISTENCIA_SESION=false` y ejecutar el
  build manual. Confirmar el resultado del CI al publicar.

## Verificación local

Pasaron 932 pruebas del backend, 267 del frontend y 8 del servidor web.
Pasaron 689 pruebas en la ejecución completa de integración con PostgreSQL y
Redis desechables. Después de cubrir sesiones futuras y reintentos del mismo
lote, pasaron 364 pruebas de asistencia de sesión, historial y permisos, incluidos
los siete escenarios de HU-62. La cobertura de asistencia con 59 pruebas alcanzó
99,70 % en líneas, 95,66 % en ramas y 100 % en funciones.

Se comprobaron 26 casos de Playwright en demo entre escritorio y móvil y tres
con API real para QR, historial y horas. Se repitieron por separado los casos
que agotaron el tiempo y se corrigió el selector del diálogo de HU-62.
Una comprobación adicional con la API real y una ventana de 360 px permitió
justificar con PNG, guardar una presencia sin evidencia, recargar y descargar
el adjunto. La prueba móvil usó emulación de navegador.

## Criterios de cálculo

El detalle del historial considera las sesiones iniciadas. Los requisitos
conservan el cálculo sobre las sesiones programadas del curso. En ambos casos
se aplica el mismo orden de exclusión de faltas justificadas. Se descuenta de
las horas acumuladas la duración programada de cada sesión justificada, con
mínimo cero por certificado válido. El PDF de la constancia se conserva.


## Archivos de la entrega

<details>
<summary>Rutas de HU-62 agrupadas por carpeta</summary>

| Carpeta | Archivos |
| --- | --- |
| `backend/` | `package.json` |
| `backend/migraciones/` | `0068-asistenciaSesion.sql` |
| `backend/src/` | `app.ts`, `server.ts` |
| `backend/src/controllers/asistencia/` | `asistenciaSesionController.ts` |
| `backend/src/dto/asistencia/` | `asistenciaSesionDto.ts` |
| `backend/src/entities/asistencia/` | `asistenciaSesion.ts` |
| `backend/src/entities/historial/` | `historial.ts` |
| `backend/src/jobs/` | `procesosAsistencia.ts` |
| `backend/src/plugins/` | `accesoSesiones.ts`, `permisos.ts` |
| `backend/src/providers/asistencia/` | `planillaAsistencia.ts` |
| `backend/src/repositories/asistencia/` | `asistenciaPuertaRepository.ts`, `asistenciaRepository.ts`, `asistenciaSesionRepository.ts`, `registroAutomatico.ts` |
| `backend/src/repositories/certificados/` | `certificadosRepository.ts` |
| `backend/src/repositories/cursos/` | `faltasTardiasRepository.ts`, `requisitosCursoRepository.ts`, `sesionesCursoRepository.ts` |
| `backend/src/repositories/historial/` | `historialRepository.ts` |
| `backend/src/repositories/reportes/` | `reportesRepository.ts` |
| `backend/src/repositories/reuniones/` | `reunionesRepository.ts` |
| `backend/src/routes/` | `asistencia.routes.ts` |
| `backend/src/services/asistencia/` | `asistenciaSesionService.ts` |
| `backend/src/services/historial/` | `historialCalculos.ts`, `historialPdf.ts`, `historialService.ts` |
| `backend/src/services/pagos/` | `voucherArchivo.ts` |
| `backend/src/shared/` | `tipoDocumento.ts` |
| `backend/test/` | `historialService.test.ts` |
| `backend/test/integracion/` | `asistenciaSesion.test.ts` |
| `docs/` | `API.md` |
| `docs/esp/` | `contratoFigmaDiciembre.md` |
| `docs/esp/sprints/asistencia-presencial/` | `AGENTS.md`, `sprint.yml` |
| `docs/esp/sprints/asistencia-presencial/hu-62/` | `SPEC.md`, `plan.md`, `todo.md` |
| `e2e/prb/demo/` | `asistenciaSesion.spec.ts` |
| `e2e/prb/real/` | `asistencia.spec.ts` |
| `frontend/` | `.env.example` |
| `frontend/src/components/ui/` | `Segmentado.tsx` |
| `frontend/src/lib/` | `capacidades.ts` |
| `frontend/src/mocks/` | `asistenciaSesion.test.ts`, `asistenciaSesion.ts`, `historial.ts` |
| `frontend/src/paginas/asistenciaSesion/` | `AsistenciaCursoPagina.tsx`, `AsistenciaSesionPagina.test.tsx`, `AsistenciaSesionPagina.tsx`, `DialogosAsistencia.tsx`, `ReporteSesiones.tsx` |
| `frontend/src/paginas/historial/` | `HistorialPagina.tsx` |
| `frontend/src/servicios/` | `asistenciaSesion.ts`, `historial.ts` |

</details>
