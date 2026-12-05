# Publicar el texto de HU-57

El CPPP debe aprobar los términos de capacitaciones y el aviso específico
sobre el tratamiento de datos antes de activar esta historia. El aviso
institucional anterior sigue disponible mientras se realiza esa aprobación.
Referencias institucionales [Ley N.° 29733](https://www.gob.pe/institucion/congreso-de-la-republica/normas-legales/243470) y
[reglamento publicado por la ANPD](https://www.gob.pe/institucion/anpd/normas-legales/6554453-16-2024-jus).

1. Aplica `0052-consentimientoVersionado.sql` con el flujo de migración habitual.
2. Confirma el texto exacto de ambos apartados y asígnale un identificador nuevo
   de hasta 40 caracteres, como `capacitaciones-v1`. Usa el entorno de prueba
   antes de activar la versión institucional.
3. En una única transacción, desactiva la versión anterior e inserta la nueva
   con `vigente=true`. No vuelvas a utilizar el identificador para otro texto.
   La base protege el contenido histórico y admite una sola versión vigente.

```sql
begin;
update "documentosConsentimiento" set vigente=false where vigente;
insert into "documentosConsentimiento" (version, terminos, privacidad, vigente)
values (:'version', :'terminos', :'privacidad', true);
commit;
```

Las variables `version`, `terminos` y `privacidad` del ejemplo son parámetros
de `psql`. Suministra el texto aprobado de ambos apartados. La aplicación
muestra texto plano y conserva los saltos de línea. Se puede comprobar la
versión pública en `/terminos`, o una versión anterior en `/terminos/<versión>`.

El alta y las aceptaciones posteriores dejan una fila por cuenta y versión en
`auditoriaRegistro`. La hora se asigna en PostgreSQL y se conserva como
`timestamptz`. Esta consulta presenta la fecha y la hora de Lima para la cuenta
seleccionada.

```sql
select accion, "versionTerminos",
       to_char(fecha at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI:SS') as "fechaLima"
from "auditoriaRegistro"
where "usuarioId" = :'usuarioId'
order by fecha, id;
```

En un acceso de prueba, comprueba que la pantalla muestra la versión publicada y
que una cuenta con una versión anterior vuelve a solicitar aceptación. El alta
con Google usa la misma comprobación y guarda el consentimiento en la transacción
que crea su cuenta local.
