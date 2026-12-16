# HU-27 · Buscar colegiados por nombre, DNI o correo

El administrador localiza cuentas para gestionar inscripciones, pagos y certificados desde Usuarios.

- Buscar por nombre o correo admite coincidencias parciales sin distinguir mayúsculas. El DNI se compara completo, incluidos los ceros iniciales.
- La lista conserva la paginación y admite limitar los resultados a agremiados. Cada fila muestra nombre, correo, rol, estado de cuenta, habilitación y solo los cuatro últimos dígitos del DNI.
- Se aplican los criterios de vigencia y vínculo de HU-33. Una cuenta activa puede estar inhabilitada. El padrón ausente o vencido se distingue de una inhabilitación.
- Si no hay coincidencias, la interfaz ayuda a revisar el término y permite restablecer la búsqueda.
- Agremiados e instructores reciben 403. El listado no incluye el DNI completo. Editar sin indicar un nuevo DNI conserva el anterior.
- Se mantiene el contrato del selector de historial en `GET /colegiados`.
