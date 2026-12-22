import { createHash, randomBytes } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { isIPv4 } from 'node:net'
import { parseEnv } from 'node:util'
import { componenteEventos } from '../jitsi/configuracionJitsi.mjs'

const entorno = parseEnv(await readFile('.env.production', 'utf8'))
const { dominioPortal, dominioApi, dominioSala, ipVideo, revision, redPortal, ADMIN_EMAIL: correo } = entorno
const dominioValido = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const dominios = [dominioPortal, dominioApi, dominioSala]
if (dominios.some(dominio => !dominioValido.test(dominio)) || new Set(dominios).size !== dominios.length)
  throw new Error('Indica tres dominios distintos en minúsculas, sin protocolo, rutas ni puertos.')
if (!isIPv4(ipVideo) || /^(0|127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(ipVideo))
  throw new Error('Indica la IPv4 pública del servidor Jitsi en ipVideo.')
if (!isIPv4(redPortal + '.2') || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(redPortal))
  throw new Error('Indica los tres primeros octetos de una subred privada libre en redPortal.')
if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('revision debe ser el SHA completo de las imágenes publicadas.')
if (!correo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Error('Configura ADMIN_EMAIL.')

const privado = 'infraestructura/produccion/privado'
// La plantilla de Prosody stable-11248-2 habilita este módulo pero la imagen no lo incluye.
const filtro = privado + '/filtroMensajes.lua'
const origen = 'https://raw.githubusercontent.com/jitsi/jitsi-meet/471fa0948abab0b973c8f4670e07068ef71817a1/resources/prosody-plugins/mod_filter_direct_messages.lua'
const checksum = '13b1b9091bf497937f858fd6dc2474b9582a1d162c3bacd0b42c2d9130bd6657'
async function prepararFiltro() {
  const contenido = await readFile(filtro).catch(async error => {
    if (error.code !== 'ENOENT') throw error
    const respuesta = await fetch(origen, { signal: AbortSignal.timeout(30000) })
    if (!respuesta.ok) throw new Error('No se pudo descargar el filtro oficial de Prosody.')
    return Buffer.from(await respuesta.arrayBuffer())
  })
  if (createHash('sha256').update(contenido).digest('hex') !== checksum)
    throw new Error('El filtro de Prosody no coincide con la revisión fijada.')
  await escribirSiFalta(filtro, contenido, 0o644)
}

const nombres = ['DB_PASSWORD', 'REDIS_PASSWORD', 'ADMIN_PASSWORD', 'JWT_SECRET', 'QR_SECRET',
  'jitsiSecreto', 'jitsiEventosSecreto', 'JICOFO_AUTH_PASSWORD', 'JVB_AUTH_PASSWORD']
await mkdir(privado, { recursive: true, mode: 0o700 })
await chmod(privado, 0o700)
const archivo = privado + '/.env'
async function escribirSiFalta(ruta, contenido, mode = 0o600) {
  try {
    await writeFile(ruta, contenido, { flag: 'wx', mode })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}
await prepararFiltro()
await escribirSiFalta(archivo, nombres.map(nombre => nombre + '=' + randomBytes(32).toString('hex') + '\n').join(''))
const secretos = parseEnv(await readFile(archivo, 'utf8'))
if (nombres.some(nombre => !/^[a-f0-9]{64}$/.test(secretos[nombre])) ||
    new Set(nombres.map(nombre => secretos[nombre])).size !== nombres.length)
  throw new Error('Comprueba el archivo privado de claves. Se requieren claves hexadecimales distintas de 64 caracteres.')

await escribirSiFalta(privado + '/backend.env', '# Opcionales de backend/.env.example, por ejemplo SMTP o Google.\n')
for (const carpeta of ['tls', 'firma', 'prosody', 'acme']) await mkdir(privado + '/' + carpeta, { recursive: true })
await chmod(privado + '/acme', 0o755)
const eventos = privado + '/prosody/gestioncapa.cfg.lua'
await writeFile(eventos, componenteEventos({
  dominio: dominioSala, apiPrefijo: 'https://' + dominioApi + '/api/jitsi', secreto: secretos.jitsiEventosSecreto
}), { mode: 0o600 })
// El directorio padre 0700 limita el acceso en el host. Prosody (UID 1000)
// recibe exclusivamente su configuración mediante montajes de solo lectura.
await chmod(privado + '/prosody', 0o755)
await chmod(eventos, process.getuid() === 1000 ? 0o600 : 0o644)
await chmod(filtro, 0o644)
console.log('Configuración preparada. Conserva privado/ y verifica el certificado TLS de los tres subdominios.')
