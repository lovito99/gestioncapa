# Seguimiento de HU-25

- [x] API, migración 0061 y permisos por sesión. La primera prueba obtuvo
  404 sin la ruta. Con el foro registrado se verifican 401 sin autenticación
  y 403 para un usuario sin acceso, incluso tras cancelar su inscripción.
- [x] Respuestas, paginación, separación de sesiones y moderación de preguntas
  y respuestas. Invertir el control de acceso hizo fallar ambos casos de HU-25.
  Tras restaurarlo pasaron los 10 casos de `sesionesCurso.test.ts`, incluido
  el caso de cierre añadido después de la suite completa de 613 pruebas.
- [x] Ficha privada. La prueba de visibilidad falló antes de añadir el control
  y pasó al integrarlo. Playwright con API real comprobó inscripción, teclado,
  publicación, respuesta y eliminación en Chromium. La ficha no desbordó a
  320, 768, 1024 ni 1440 px. Actualizar el hilo evita enviar un borrador como
  pregunta nueva si la pregunta original se eliminó.
- [x] Tipos de backend, frontend y E2E. La prueba de arquitectura detectó
  dos dependencias entre capas que se corrigieron. Pasaron las 832 pruebas
  del backend, 221 de Vitest y 8 del servidor frontend. El lint terminó sin
  errores y con tres advertencias en archivos ajenos a la historia.
- [ ] Aplicar `npm run migrate` en el entorno de destino. La migración solo
  se ejecutó sobre bases aisladas de prueba.
- [ ] Build manual a cargo del usuario.
