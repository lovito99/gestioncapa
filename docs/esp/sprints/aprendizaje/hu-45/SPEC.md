# HU-45 · Trabajo final del curso

NR-10 del CPPP. El instructor asignado activa un trabajo obligatorio en
la configuración de requisitos de HU-44. Define el plazo en hora de Lima
y la nota mínima sobre 20. Los cursos sin trabajo conservan sus reglas.

- El colegiado con acceso vigente entrega un PDF de hasta 5 MB dentro del
  plazo. La fecha de recepción se valida en el servidor. La ficha distingue
  pendiente, entregado y calificado. Solo se guarda una entrega por titular.
- El instructor asignado descarga el PDF y registra nota de 0 a 20 y
  comentario. El titular consulta su resultado incluso tras el cierre.
  Ambos pueden descargar el documento de forma privada.
- Un formato inválido, un archivo excesivo o un plazo vencido producen un
  mensaje claro. La entrega no se sobrescribe al repetir una solicitud.
- El trabajo requiere una calificación que alcance el mínimo. Esta regla
  se suma a las demás condiciones de avance y certificación. La nota del
  examen sigue siendo independiente.

## Decisiones de implementación

La primera entrega fija el plazo y la nota mínima. El instructor puede
calificar una sola vez, incluso después de la fecha límite de entrega.
El cierre colectivo protege el plazo de los colegiados que aún no entregaron
y espera la corrección de todos los trabajos recibidos. Para los cursos con
sesiones hay que planificar la corrección dentro de los siete días posteriores
a la última sesión, según HU-20.

El flujo se ofrece con la API real, como la configuración de HU-44.
La migración 0058 mantiene desactivado el trabajo en cursos existentes.
