# Cursos vigentes en la web del CPPP

La sección obtiene las tarjetas de GestionCapa cada vez que el visitante abre
o recarga la página. Cada título enlaza a la ficha pública, donde el visitante
puede consultar las condiciones de inscripción y continuar el trámite.

## Insertar la sección

1. Confirma con quien administra GestionCapa el origen HTTPS de la web del CPPP
   tal como aparece en el navegador, incluyendo `www` si corresponde. Ese origen
   se configura en el backend como `webCpppOrigen`. El sitio de pruebas puede
   utilizar su propio entorno de GestionCapa con el origen correspondiente.
2. Sustituye `https://capacitaciones.example.org` por el origen público de
   GestionCapa en `data-catalogo`. Debe servir la API, las portadas y las fichas.
3. Copia el estilo, la sección `cursosCppp` y el script del [ejemplo HTML](ejemplos/cursosWebCppp.html)
   al bloque de la web. Si el gestor mueve JavaScript a un archivo del tema,
   conserva el tipo módulo y cárgalo después de insertar la sección. Si el sitio
   usa CSP, permite el origen público de GestionCapa en `connect-src` e `img-src`.
4. Abre la página en una sesión anónima. Revisa la portada, el título, las
   fechas, la modalidad y la tarifa. Abre un título y comprueba que **Inscribirme**
   lleva al acceso de GestionCapa conservando el curso elegido.

El listado usa el origen público `catalogoOrigenPublico` y, si se omite, usa
`FRONTEND_URL`. Configura el proxy público para conservar las cabeceras de la API
y respetar `Cache-Control: no-store`. Si el CMS consulta desde su servidor, puede
usar la misma API sin enviar `Origin`, con un tiempo de espera y sin cachear el
listado ni la sección que lo contiene entre cargas.

## Contrato de la API

```http
GET /api/publico/cursos/vigentes?pagina=1&tamanoPagina=6
```

No requiere token ni cookies. Desde el navegador usa `credentials: 'omit'` y los
encabezados predeterminados de `fetch`. La respuesta `200` contiene `items`,
`total`, `pagina`, `tamanoPagina` y `totalPaginas`. `tamanoPagina` admite de 1 a
50 elementos. Una página fuera del rango devuelve `items: []`. Los parámetros
inválidos devuelven `422`.

| Campo de cada tarjeta | Contenido |
| --- | --- |
| `id`, `titulo` | Identificador público y nombre del curso. |
| `fechaInicio`, `fechaFin` | Fechas de Lima `AAAA-MM-DD` o `null` si están por confirmar. |
| `modalidad` | `PRESENCIAL`, `VIRTUAL`, `HIBRIDA` o `GRABADO`. |
| `costo`, `modalidadCobro` | Tarifa en soles del CPPP. `0` indica gratuidad. `CERTIFICADO` indica que el importe se cobra por la constancia. La ficha muestra las tarifas y condiciones vigentes para cada público. |
| `portadaUrl` | URL absoluta de la portada o de la ilustración general. |
| `url` | URL absoluta de la ficha pública de HU-22. |

La respuesta se limita a las tarjetas y la paginación. El mismo día de la fecha de
fin todavía cuenta como vigente en Lima. Un curso que termina, se despublica, se
posterga o se cancela deja de salir tras la próxima carga. Una lista vacía es un
resultado válido. Si falla la API, el ejemplo muestra un mensaje y permite
reintentar al recargar. Si el navegador rechaza la llamada, revisa que el origen
real coincida con `webCpppOrigen` y que la política del sitio permita la conexión.
