# HU-25 · Foro de preguntas por sesión

RF-37 del CPPP. Desde la ficha privada del curso, el colegiado inscrito con
acceso vigente y el instructor asignado pueden plantear dudas y responder
preguntas de una sesión. Cada mensaje guarda la sesión, el autor autenticado
y la fecha del servidor. La interfaz muestra la hora de Lima.

- El hilo paginado muestra los mensajes más recientes primero y cita la
  pregunta al responder. Solo admite texto plano de 1 a 2000 caracteres.
- Un usuario sin inscripción ni función en el curso recibe 403 al consultar o
  publicar. Una pregunta de otra sesión o eliminada no admite respuestas.
- El administrador lee y elimina preguntas o respuestas. El texto eliminado
  desaparece también de las citas. Las demás intervenciones se conservan.
- Solo se publica en sesiones programadas de cursos publicados con convocatoria
  vigente. El cierre permite consulta y moderación. No se modifica el catálogo
  público, el modo demo, el aula grabada ni la asistencia.

## Límites y verificación

Usar la matriz de permisos, el acceso al contenido y las capas de cursos de
`backend/src`. En `frontend/src` reutilizar la ficha, React Query y los
componentes comunes. Seguir el estilo de la carpeta, por ejemplo
`const sesionId = idCurso.parse(solicitud.params.id)`. Evitar dependencias
nuevas y cambios a migraciones previas. Consultar antes de ampliar el alcance.

Desde la raíz, ejecutar `npm run typecheck`, `npm test`, `npm run lint -w frontend`
y `NODE_ENV=test npm run test:integracion` con PostgreSQL y Redis aislados.
Cubrir el contrato HTTP en `backend/test/integracion` y la visibilidad del foro
con Vitest en `frontend/src/paginas/cursos`. Ejecutar `npm run e2e:tipos` y
`npm run e2e:real -- foroSesion.spec.ts` para el recorrido en Chromium.
El usuario ejecuta el build y las operaciones Git.
