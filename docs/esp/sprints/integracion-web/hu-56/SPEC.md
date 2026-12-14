# HU-56 Cursos vigentes en la web del CPPP

La web institucional lee una página de tarjetas desde la API pública. Cada
tarjeta contiene el título, las fechas, la modalidad, la tarifa en soles, una
portada y el enlace absoluto a la ficha pública de HU-22. Si el curso no tiene
portada propia se usa la ilustración general del catálogo.

El listado aplica el criterio de vigencia del catálogo. Incluye cursos
publicados con convocatoria abierta o confirmada y fecha final de hoy o
posterior, según el calendario de Lima. También incluye cursos publicados sin
fecha final. Si el curso termina, se despublica, se posterga o se cancela,
desaparece en la próxima consulta. La respuesta incluye solo datos de las
tarjetas y de paginación.

La consulta entre sitios se habilita únicamente para el origen web acordado
con el CPPP y se realiza sin credenciales. La [guía de integración](../../../cursosWebCppp.md)
incluye un ejemplo HTML y las comprobaciones para el encargado de la web.
