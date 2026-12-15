# HU-15 · Categorías y etiquetas de cursos

El administrador crea categorías y etiquetas y asigna una categoría y cero o
más etiquetas por curso. Puede cambiar la clasificación de borradores y
publicados sin modificar módulos, sesiones, cobro ni inscripciones.

- En ambos catálogos las opciones incluyen las categorías iniciales disponibles
  y la clasificación de los cursos visibles. Un borrador por sí solo no revela
  categorías nuevas ni etiquetas. La búsqueda y los filtros se combinan antes
  de paginar y se conservan en la URL.
- Eliminar una categoría con borradores o publicados devuelve 409 y pide
  reasignarlos. Una vez reasignados puede eliminarse. Los cerrados conservan
  su categoría histórica.
- NR-15 reserva la etiqueta Gratuito para el costo cero. Cambiar el costo
  actualiza el filtro y la tarjeta sin intervención del administrador.
- Solo ADMIN puede gestionar la clasificación. Se conserva la creación anterior
  con categoría libre y el valor predeterminado General.
