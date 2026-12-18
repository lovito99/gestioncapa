import { SignJWT } from "jose";

export type ConfiguracionJitsi = {
  jitsiDominio: string;
  jitsiAplicacion: string;
  jitsiSecreto: string;
};

export type IdentidadJitsi = {
  identificador: string; nombre: string; correo?: string; moderador?: boolean; espera?: boolean;
};

export async function emitirCredencialJitsi(configuracion: ConfiguracionJitsi, usuario: IdentidadJitsi, nombreSala: string, ahora = Math.floor(Date.now() / 1000)) {
  return new SignJWT({
    room: nombreSala,
    // Conserva la espera de HU-26 para consumidores que no especifican la política.
    context: {
      user: {
        id: usuario.identificador, name: usuario.nombre, email: usuario.correo, moderator: usuario.moderador,
        lobby: usuario.moderador === false && usuario.espera !== false ? true : undefined
      }
    }
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(configuracion.jitsiAplicacion)
    .setAudience(configuracion.jitsiAplicacion)
    .setSubject(configuracion.jitsiDominio)
    .setIssuedAt(ahora)
    .setNotBefore(ahora - 10)
    .setExpirationTime(ahora + 300)
    .sign(new TextEncoder().encode(configuracion.jitsiSecreto));
}
