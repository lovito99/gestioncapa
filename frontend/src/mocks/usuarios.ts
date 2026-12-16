import { http, HttpResponse } from 'msw'
import { z } from 'zod'
import { usuarios } from './datos'
import { dniPorUsuario, enmascararDni } from './asistenciaPuerta'
import type { Rol } from '@/types/api'
const API = import.meta.env.VITE_API_URL ?? '/api'
const datosUsuario = z.object({ nombre:z.string().trim().min(1).max(120),email:z.email().trim().toLowerCase().optional(),dni:z.string().regex(/^\d{8}$/).optional(),rol:z.enum(['admin','instructor','agremiado']),activo:z.boolean(),motivo:z.string().trim().min(1).max(1000),password:z.string().min(8).optional() }).strict()
const etiquetas = { ADMIN:'Administrador',INSTRUCTOR:'Instructor',AGREMIADO:'Agremiado' }
const publico = (u: typeof usuarios[number]) => ({ id:u.id,nombre:u.nombre,email:u.email,dni:u.dni??null,rol:u.rol.toLowerCase(),activo:u.activo!==false })
// El padrón de la demo solo incluye las cuentas iniciales verificadas.
const titulares = new Map(Object.entries(dniPorUsuario).map(([id, dni]) => [dni, id]))
const dniDe = (u: typeof usuarios[number]) => u.dni ?? dniPorUsuario[u.id]

function filaUsuario(u: typeof usuarios[number]) {
  const dni = dniDe(u)
  const titular = dni && titulares.get(dni)
  const habilitacion = !dni ? 'SIN_DNI' : !titular ? 'NO_ENCONTRADO' : titular === u.id ? 'HABILITADO' : 'SIN_VINCULO'
  return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol.toLowerCase(), activo: u.activo !== false,
    dniParcial: enmascararDni(dni), habilitacion }
}

function autorizar(request: Request) {
  const actor=usuarios.find(u => u.activo!==false && request.headers.get('Authorization')===`Bearer demo-${u.id}`)
  const status=actor ? 403 : 401
  return actor?.rol==='ADMIN' ? { actor } : { error:HttpResponse.json({ code:actor?'SIN_PERMISO':'NO_AUTENTICADO',message:'No tienes permiso para gestionar usuarios.' },{status}) }
}
export const handlersUsuarios = [
  http.get(`${API}/usuarios`,({request}) => {
    const auth=autorizar(request);if(auth.error)return auth.error
    const parametros = new URL(request.url).searchParams
    const pagina = Number(parametros.get('pagina') ?? 1)
    const tamano = Number(parametros.get('tamanoPagina') ?? 20)
    const buscar = (parametros.get('buscar') ?? '').trim().toLocaleLowerCase('es')
    const rol = parametros.get('rol')
    if (!Number.isInteger(pagina) || pagina < 1 || !Number.isInteger(tamano) || tamano < 1 || tamano > 50
      || buscar.length > 180 || (rol !== null && !['admin', 'instructor', 'agremiado'].includes(rol))) {
      return HttpResponse.json({ message: 'Revisa la búsqueda y la paginación.' }, { status: 422 })
    }
    const lista = usuarios.filter(u => (!rol || u.rol.toLowerCase() === rol)
      && (dniDe(u) === buscar || `${u.nombre} ${u.email}`.toLocaleLowerCase('es').includes(buscar)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.id.localeCompare(b.id))
    const items = lista.slice((pagina - 1) * tamano, pagina * tamano).map(filaUsuario)
    return HttpResponse.json({ items, total: lista.length, pagina, tamanoPagina: tamano }, { headers: { 'Cache-Control': 'private, no-store' } })
  }),
  ...(['POST','PUT'] as const).map(metodo => http[metodo==='POST'?'post':'put'](`${API}/usuarios${metodo==='PUT'?'/:id':''}`,async ({request,params}) => {
    const auth=autorizar(request);if(auth.error)return auth.error
    const validacion=datosUsuario.safeParse(await request.json())
    if(!validacion.success || (metodo==='POST'&&(!validacion.data.password||!validacion.data.email)))return HttpResponse.json({code:'VALIDACION',message:'Completa los datos y el motivo.'},{status:422})
    const datos=validacion.data
    const existente=metodo==='PUT'?usuarios.find(u => u.id===params.id):undefined
    if(metodo==='PUT'&&!existente)return HttpResponse.json({message:'El usuario no existe.'},{status:404})
    if(existente?.id===auth.actor!.id && (!datos.activo||datos.rol!=='admin'))return HttpResponse.json({message:'No puedes desactivar tu propia cuenta ni retirar tu rol de administrador.'},{status:409})
    if(usuarios.some(u => u.email===datos.email&&u.id!==existente?.id))return HttpResponse.json({message:'Este correo ya tiene una cuenta.'},{status:409})
    if(datos.dni&&usuarios.some(u => dniDe(u)===datos.dni&&u.id!==existente?.id))return HttpResponse.json({code:'DNI_REGISTRADO',message:'Ese DNI ya está asociado a otra cuenta.'},{status:409})
    const rol=datos.rol.toUpperCase() as Rol
    if(existente)Object.assign(existente,{nombre:datos.nombre,email:datos.email??existente.email,rol,cargo:etiquetas[rol],activo:datos.activo})
    else usuarios.push({id:crypto.randomUUID(),nombre:datos.nombre,email:datos.email!,rol,cargo:etiquetas[rol],password:datos.password!,activo:datos.activo,debeCambiarContrasena:true})
    if (datos.dni) (existente ?? usuarios.at(-1)!).dni = datos.dni
    return HttpResponse.json(publico(existente??usuarios.at(-1)!),{status:metodo==='POST'?201:200})
  })),
]
