# Seguimiento de HU-64

- [x] Aplicar el modo por reunión y validar permisos, inscripción y aviso de grabación.
- [x] Canjear un enlace una sola vez, incluso con solicitudes simultáneas.
- [x] Separar la identidad de invitado de las cuentas y de la asistencia.
- [x] Verificar el ingreso en Prosody y sustituir la conexión anterior de la cuenta.
- [x] Comprobar el vestíbulo y la espera en Chromium a 320, 768, 1024 y 1440 px.
- [ ] Aplicar la migración 0067 y [actualizar Prosody](../../../../reuniones.md#actualización-para-hu-64) en destino.
- [ ] Revisar si el entorno desactivó explícitamente `VITE_INVITADOS_SALA` y ejecutar el build manual.

## Verificación local

Pasaron 901 pruebas de backend, 264 de frontend y 8 del servidor web.
Pasaron TypeScript de ambos espacios de trabajo y E2E, Oxlint sobre el código
modificado y `git diff --check`. En PostgreSQL y Redis temporales se ejecutaron
419 pruebas de integración de permisos, sesiones, reuniones, asistencia y
certificados.

Se usaron datos sintéticos y una instancia aislada de Jitsi
`stable-11248-2`. Los tres recorridos con Playwright y la API real se
ejecutaron mediante scripts temporales externos al repositorio.

1. Configurar «Todos» y el aviso de grabación antes de iniciar. Generar el
   enlace y verificar que el intento anticipado conserva el código. Iniciar
   la sala, entrar en espera y admitir la visita.
2. Esperar como invitado desde antes de llegar el anfitrión. Entrar como
   inscrito mientras la visita sigue pendiente. Expulsar al inscrito y
   comprobar que su JWT anterior ya no sirve. Finalizar y repetir la
   comprobación con la credencial del anfitrión.
3. Admitir, rechazar y expulsar invitados desde el panel. Cambiar de equipo
   con una cuenta, comprobar el aviso de sustitución, admitir inscritos en
   «Todos» y volver a «Solo invitados» con una solicitud pendiente.

## Archivos de la historia

Rutas relativas a la raíz del repositorio.

- `backend/migraciones/` [0067-invitadosSala.sql](../../../../../backend/migraciones/0067-invitadosSala.sql)
- `backend/src/controllers/jitsi/` [jitsiEventosController.ts](../../../../../backend/src/controllers/jitsi/jitsiEventosController.ts)
- `backend/src/controllers/reuniones/` [reunionesController.ts](../../../../../backend/src/controllers/reuniones/reunionesController.ts)
- `backend/src/dto/jitsi/` [eventoOcupanteDto.ts](../../../../../backend/src/dto/jitsi/eventoOcupanteDto.ts)
- `backend/src/dto/reuniones/` [reunionDto.ts](../../../../../backend/src/dto/reuniones/reunionDto.ts)
- `backend/src/entities/reuniones/` [reunion.ts](../../../../../backend/src/entities/reuniones/reunion.ts)
- `backend/src/plugins/` [permisos.ts](../../../../../backend/src/plugins/permisos.ts)
- `backend/src/providers/jitsi/` [credencialJitsi.ts](../../../../../backend/src/providers/jitsi/credencialJitsi.ts)
- `backend/src/repositories/reuniones/` [reunionesRepository.ts](../../../../../backend/src/repositories/reuniones/reunionesRepository.ts)
- `backend/src/routes/` [jitsi.routes.ts](../../../../../backend/src/routes/jitsi.routes.ts), [reuniones.routes.ts](../../../../../backend/src/routes/reuniones.routes.ts)
- `backend/src/services/jitsi/` [eventosJitsiService.ts](../../../../../backend/src/services/jitsi/eventosJitsiService.ts)
- `backend/src/services/reuniones/` [reunionesService.ts](../../../../../backend/src/services/reuniones/reunionesService.ts)
- `backend/test/` [configuracionJitsi.test.ts](../../../../../backend/test/configuracionJitsi.test.ts), [reunionesService.test.ts](../../../../../backend/test/reunionesService.test.ts)
- `backend/test/integracion/` [sesionesVirtuales.test.ts](../../../../../backend/test/integracion/sesionesVirtuales.test.ts)
- `docs/` [API.md](../../../../../docs/API.md), [reuniones.md](../../../../../docs/reuniones.md)
- `docs/esp/` [contratoFigmaDiciembre.md](../../../../../docs/esp/contratoFigmaDiciembre.md), [sesionesVirtuales.md](../../../../../docs/esp/sesionesVirtuales.md)
- `docs/esp/sprints/sala-virtual/` [AGENTS.md](../../../../../docs/esp/sprints/sala-virtual/AGENTS.md), [sprint.yml](../../../../../docs/esp/sprints/sala-virtual/sprint.yml)
- `docs/esp/sprints/sala-virtual/hu-64/` [SPEC.md](../../../../../docs/esp/sprints/sala-virtual/hu-64/SPEC.md), [plan.md](../../../../../docs/esp/sprints/sala-virtual/hu-64/plan.md), [todo.md](../../../../../docs/esp/sprints/sala-virtual/hu-64/todo.md)
- `frontend/` [.env.example](../../../../../frontend/.env.example)
- `frontend/src/lib/` [capacidades.ts](../../../../../frontend/src/lib/capacidades.ts)
- `frontend/src/mocks/` [figmaDiciembre.test.ts](../../../../../frontend/src/mocks/figmaDiciembre.test.ts), [invitados.ts](../../../../../frontend/src/mocks/invitados.ts)
- `frontend/src/paginas/cursos/sesiones/` [ProgramarSesionPagina.tsx](../../../../../frontend/src/paginas/cursos/sesiones/ProgramarSesionPagina.tsx)
- `frontend/src/paginas/reuniones/` [ControlInvitados.tsx](../../../../../frontend/src/paginas/reuniones/ControlInvitados.tsx), [InvitadoSalaPagina.tsx](../../../../../frontend/src/paginas/reuniones/InvitadoSalaPagina.tsx), [ReunionesPagina.tsx](../../../../../frontend/src/paginas/reuniones/ReunionesPagina.tsx), [SalaReunionPagina.tsx](../../../../../frontend/src/paginas/reuniones/SalaReunionPagina.tsx), [piezasSala.tsx](../../../../../frontend/src/paginas/reuniones/piezasSala.tsx), [salaSegura.test.tsx](../../../../../frontend/src/paginas/reuniones/salaSegura.test.tsx), [salaSegura.tsx](../../../../../frontend/src/paginas/reuniones/salaSegura.tsx)
- `frontend/src/servicios/` [invitados.ts](../../../../../frontend/src/servicios/invitados.ts), [salaJitsi.test.ts](../../../../../frontend/src/servicios/salaJitsi.test.ts), [salaJitsi.ts](../../../../../frontend/src/servicios/salaJitsi.ts)
- `infraestructura/jitsi/` [configuracionJitsi.mjs](../../../../../infraestructura/jitsi/configuracionJitsi.mjs), [gestioncapa.lua](../../../../../infraestructura/jitsi/gestioncapa.lua), [preparar.mjs](../../../../../infraestructura/jitsi/preparar.mjs)
