# HU-30 · Autorizar un intento adicional

RF-21. El instructor asignado y el administrador pueden conceder un intento
a un colegiado que agotó su saldo en una evaluación publicada. El registro
incluye la evaluación, el titular, el número de intentos ya usados, el actor
autenticado, la fecha del servidor y el motivo obligatorio (1 a 500 caracteres).

- El agremiado recibe 403 aunque solicite un intento para sí mismo. El
  instructor ajeno tampoco accede al listado ni puede autorizar.
- Solo se admiten inscripciones vigentes y resultados abiertos. Cada autorización
  cubre un agotamiento concreto. Repetir la misma solicitud no habilita otro
  envío, incluso después de consumir el intento. Si vuelve a agotarse el saldo
  se requiere una nueva decisión motivada.
- Se conserva la política de HU-19, la mejor nota, los requisitos de avance,
  la idempotencia de las entregas y el cierre por certificación o retención.
  La justificación es privada y el colegiado solo recibe su saldo.
- La gestión y configuración de evaluaciones comparten el formulario en la
  API real. El administrador no necesita acceso a preguntas ni claves.
