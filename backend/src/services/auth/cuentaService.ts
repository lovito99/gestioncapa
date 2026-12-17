import { createHash, randomBytes } from "node:crypto";
import type { DatosAcademicos } from "../../entities/auth/usuarioPublico.js";
import type { cuentaRepository } from "../../repositories/auth/cuentaRepository.js";
import type { AuthService } from "./authService.js";
import { ErrorAplicacion } from "../../shared/errorAplicacion.js";

export type EnviarCorreoCuenta = (correo: string, asunto: string, texto: string) => Promise<void>;
type ActorCuenta = { id: number; version: number };
type Limitar = (grupo: string, llave: string, maximo: number, segundos: number) => Promise<number>;

const opaco = () => randomBytes(32).toString("base64url");
const huellaDe = (valor: string) => createHash("sha256").update(valor).digest("hex");
const enlaceInvalido = () => new ErrorAplicacion(422, "ENLACE_INVALIDO", "El enlace venció o ya se usó. Solicita uno nuevo.");
const sesionVencida = () => new ErrorAplicacion(401, "NO_AUTENTICADO", "Vuelve a iniciar sesión.");
const correoOcupado = () => new ErrorAplicacion(409, "CORREO_EN_USO", "Ese correo ya está asociado a una cuenta.");

type Dependencias = {
  repo: typeof cuentaRepository;
  auth: Pick<AuthService, "login">;
  claves: { cifrar(valor: string): Promise<string>; comparar(valor: string, hash: string): Promise<boolean> };
  limitar: Limitar;
  desbloquear(correo: string): Promise<unknown>;
  envio: () => EnviarCorreoCuenta | undefined;
  origen: string;
};

export function crearCuentaService({ repo, auth, claves, limitar, desbloquear, envio, origen }: Dependencias) {
  async function limite(grupo: string, llave: string, maximo: number, segundos = 60) {
    const espera = await limitar(grupo, llave, maximo, segundos);
    if (espera > 0) throw new ErrorAplicacion(429, "LIMITE_PETICIONES", "Espera un momento antes de intentarlo otra vez.", { details: { espera } });
  }

  function enlace(ruta: string, token: string) {
    const url = new URL(ruta, origen);
    url.hash = new URLSearchParams({ token }).toString();
    return url.href;
  }

  async function perfil(actor: ActorCuenta) {
    const datos = await repo.perfil(actor.id, actor.version);
    if (!datos) throw sesionVencida();
    return datos;
  }

  return {
    perfil,

    async recuperar(email: string, ip: string, fallo: () => void) {
      await limite("recuperarIp", ip, 10);
      if (await limitar("recuperarBuzon", email, 3, 900) > 0) return;
      const enviar = envio();
      if (!enviar) return;
      // La respuesta pública no espera el acceso a la cuenta ni la entrega SMTP.
      void (async () => {
        const token = opaco();
        const huella = huellaDe(token);
        if (!await repo.emitir("RECUPERACION", huella, email)) return;
        try {
          await enviar(email, "Recupera tu contraseña de GestionCapa",
            `Establece una nueva contraseña en este enlace, válido durante 30 minutos:\n\n${enlace("/recuperar", token)}\n\nSi no lo solicitaste, ignora el correo.`);
        } catch (error) {
          await repo.revocar(huella);
          throw error;
        }
      })().catch(fallo);
    },

    async confirmarRecuperacion(token: string, password: string, ip: string, fallo: () => void) {
      await limite("confirmarRecuperacion", ip, 15);
      const huella = huellaDe(token);
      const titular = await repo.titular("RECUPERACION", huella);
      if (!titular?.hash) throw enlaceInvalido();
      if (await claves.comparar(password, titular.hash)) {
        throw new ErrorAplicacion(422, "CLAVE_REPETIDA", "Elige una contraseña distinta de la anterior.");
      }
      const usuarioId = await repo.aplicar("RECUPERACION", huella, titular, await claves.cifrar(password));
      if (!usuarioId) throw enlaceInvalido();
      await desbloquear(titular.email).catch(fallo);
      void envio()?.(titular.email, "Cambió tu contraseña de GestionCapa",
        "Se restableció la contraseña de tu cuenta. Si no fuiste tú, comunícate con el CPPP.").catch(fallo);
      return { usuarioId };
    },

    async editarAcademico(actor: ActorCuenta, datos: DatosAcademicos) {
      const actualizado = await repo.editarAcademico(actor.id, actor.version, datos);
      if (!actualizado) throw sesionVencida();
      return actualizado;
    },

    async editarCelular(actor: ActorCuenta, celular: string) {
      const actualizado = await repo.editarCelular(actor.id, actor.version, celular);
      if (!actualizado) throw sesionVencida();
      return actualizado;
    },

    async solicitarCorreo(actor: ActorCuenta, email: string, password: string | undefined) {
      await limite("cambioCorreo", String(actor.id), 5, 900);
      const enviar = envio();
      if (!enviar) throw new ErrorAplicacion(503, "CORREO_NO_DISPONIBLE", "La confirmación por correo no está disponible. Intenta más tarde.");
      const cuenta = await perfil(actor);
      if (email === cuenta.email.toLowerCase()) throw new ErrorAplicacion(422, "MISMO_CORREO", "Indica un correo diferente.");
      if (cuenta.tieneContrasena) {
        const resultado = password ? await auth.login(cuenta.email, password) : null;
        if (resultado?.tipo === "bloqueado") {
          throw new ErrorAplicacion(423, "ACCESO_BLOQUEADO", "El acceso está bloqueado temporalmente. Intenta más tarde.",
            { details: { espera: resultado.segundos } });
        }
        if (resultado?.tipo !== "aceptado" || String(resultado.usuario.id) !== String(actor.id)) {
          throw new ErrorAplicacion(422, "CLAVE_INCORRECTA", "Comprueba tu contraseña actual.");
        }
      }
      if (await repo.correoOcupado(email)) throw correoOcupado();
      await limite("confirmacionBuzon", email, 3, 900);
      const token = opaco();
      const huella = huellaDe(token);
      if (!await repo.emitir("CORREO", huella, cuenta.email.toLowerCase(), { ...actor, destino: email })) throw sesionVencida();
      try {
        await enviar(email, "Confirma tu nuevo correo de GestionCapa",
          `Confirma tu nuevo correo con este enlace, válido durante 30 minutos:\n\n${enlace("/confirmar-correo", token)}\n\nSi no lo solicitaste, ignora el correo.`);
      } catch {
        await repo.revocar(huella);
        throw new ErrorAplicacion(503, "CORREO_NO_DISPONIBLE", "No se pudo enviar el enlace. Intenta más tarde.");
      }
    },

    async confirmarCorreo(token: string, ip: string) {
      await limite("confirmarCorreo", ip, 15);
      const huella = huellaDe(token);
      const titular = await repo.titular("CORREO", huella);
      if (!titular) throw enlaceInvalido();
      try {
        const usuarioId = await repo.aplicar("CORREO", huella, titular);
        if (!usuarioId) throw enlaceInvalido();
        return { usuarioId };
      } catch (error) {
        if ((error as { code?: string }).code === "23505") throw correoOcupado();
        throw error;
      }
    }
  };
}

export type CuentaService = ReturnType<typeof crearCuentaService>;
