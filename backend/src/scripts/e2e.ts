import { Pool } from 'pg'
import { env } from '../config/env.js'
import { sembrarDatos } from '../shared/seed.js'
import { pool } from '../shared/database.js'
import { migrar } from '../shared/migraciones.js'
import { legalRepository, publicarLegal } from '../repositories/legal/legalRepository.js'
import { prepararPublicacionLegal } from '../services/legal/publicacionLegalService.js'

// Este comando prepara y reinicia clases únicamente en la base exclusiva de E2E.
if (env.NODE_ENV !== 'test' || env.DB_NAME !== 'gestioncapa_e2e') {
  throw new Error('E2E requiere NODE_ENV=test y DB_NAME=gestioncapa_e2e.')
}

const conexion = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: 'postgres',
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
})

try {
  const existe = await conexion.query('select 1 from pg_database where datname = $1', [env.DB_NAME])
  if (existe.rowCount === 0) {
    await conexion.query('create database gestioncapa_e2e')
  }
} finally {
  await conexion.end()
}

// Un usuario por rol (mismas cuentas que el modo demo) para las pruebas ROL-02.
try {
  await migrar(pool)
  // Solo en gestioncapa_e2e (verificado arriba): cada ejecución empieza sin clases.
  await pool.query('truncate classes restart identity cascade')
  await sembrarDatos()
  // Esta base exclusiva de E2E usa las identidades ficticias del historial demo.
  await pool.query(`insert into "padronCppp"(dni,habilitado,"usuarioIdVerificado")
    select dni,true,id from users where role='agremiado' and dni is not null
    and email in ('maria.quispe@demo.cpppregion-cusco.com','luz.apaza@demo.cpppregion-cusco.com')
    on conflict(dni) do update set habilitado=true,"usuarioIdVerificado"=excluded."usuarioIdVerificado"`)
  await pool.query(`insert into "controlPadronCppp"(id,"validadoEn","vigenteHasta") values (1,now(),now()+interval '1 day')
    on conflict(id) do update set "validadoEn"=excluded."validadoEn","vigenteHasta"=excluded."vigenteHasta"`)
  // Precondición sintética para regresiones E2E; el guard inicial prohíbe otras bases.
  let legal = await legalRepository.vigente()
  if (!legal) {
    const texto = { version: 'e2e-1', titulo: 'Texto sintético E2E', contenido: 'Exclusivo de gestioncapa_e2e. Sin validez institucional.' }
    await publicarLegal(prepararPublicacionLegal({ revision: '57c54000-0000-4000-8000-000000000001', estado: 'APROBADO',
      referenciaAprobacion: 'FIXTURE-E2E-NO-APROBACION-CPPP', terminos: texto, privacidad: texto }))
    legal = await legalRepository.vigente()
  }
  if (!legal) throw new Error('No se pudo preparar la revisión legal de E2E.')
  const actores = await pool.query("select id from users where active and role in ('agremiado','instructor')")
  for (const actor of actores.rows) await legalRepository.aceptar(Number(actor.id), legal.revision)
  console.log('Base gestioncapa_e2e lista con usuarios y capacitación demo.')
} finally {
  await pool.end()
}
