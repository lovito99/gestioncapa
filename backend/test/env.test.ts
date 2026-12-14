import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { EnvError, parseEnv } from "../src/config/env.schema.js";

const entornoValido = {
  DB_HOST: "localhost",
  DB_NAME: "gestiondecapacitacion",
  DB_USER: "gestiondecapacitacion",
  DB_PASSWORD: "prueba-ficticia-postgres",
  REDIS_URL: "redis://:prueba-ficticia-redis@localhost:6379",
  JWT_SECRET: "secreto-propio-de-prueba-con-mas-de-32-caracteres",
  ADMIN_EMAIL: "admin@gestioncapa.local",
  ADMIN_PASSWORD: "ClavePropia123!",
  QR_SECRET: "secreto-propio-del-qr-con-mas-de-32-caracteres"
};
const entornoProduccion = {
  NODE_ENV: "production",
  FRONTEND_URL: "https://aula.example.org",
  proxyHttpsConfiable: "127.0.0.1"
};

function errorDe(source: Record<string, string | undefined>) {
  try {
    parseEnv(source);
  } catch (error) {
    assert.ok(error instanceof EnvError, "debe lanzar EnvError");
    return error;
  }
  assert.fail("la configuración debía ser rechazada");
}

describe("Característica: Configuración validada al arrancar", () => {
  test("CFG-01: Dado que falta JWT_SECRET, cuando se valida, entonces indica que falta", () => {
    const { JWT_SECRET: _omitida, ...source } = entornoValido;
    const error = errorDe(source);

    assert.deepEqual(error.problemas, [{ variable: "JWT_SECRET", motivo: "falta" }]);
    assert.match(error.message, /JWT_SECRET: falta/);
  });

  test("CFG-02: Dado ADMIN_PASSWORD con el valor de ejemplo, cuando se valida, entonces lo rechaza", () => {
    const error = errorDe({ ...entornoValido, ADMIN_PASSWORD: "CambiaEstaClave123!" });

    assert.deepEqual(error.problemas.map((p) => p.variable), ["ADMIN_PASSWORD"]);
    assert.match(error.message, /ADMIN_PASSWORD: tiene el valor de ejemplo/);
  });

  test("CFG-02: Dado JWT_SECRET con el marcador de .env.example, cuando se valida, entonces lo rechaza", () => {
    const error = errorDe({ ...entornoValido, JWT_SECRET: "CAMBIA_ESTE_SECRETO_JWT_DE_32_CARACTERES_MINIMO" });

    assert.match(error.message, /JWT_SECRET: tiene el valor de ejemplo/);
  });

  test("QR-05: Dado que falta QR_SECRET, cuando se valida, entonces indica que falta", () => {
    const { QR_SECRET: _omitida, ...source } = entornoValido;

    assert.deepEqual(errorDe(source).problemas, [{ variable: "QR_SECRET", motivo: "falta" }]);
  });

  test("QR-05: Dado QR_SECRET con el marcador o corto, cuando se valida, entonces lo rechaza", () => {
    assert.match(errorDe({ ...entornoValido, QR_SECRET: "CAMBIA_ESTE_SECRETO_QR_DE_32_CARACTERES_MINIMO" }).message, /QR_SECRET: tiene el valor de ejemplo/);
    assert.match(errorDe({ ...entornoValido, QR_SECRET: "corto" }).message, /QR_SECRET: debe tener al menos 32 caracteres/);
  });

  test("CFG-03: Dado DB_PASSWORD vacía, cuando se valida, entonces indica que falta", () => {
    const error = errorDe({ ...entornoValido, DB_PASSWORD: "  " });

    assert.deepEqual(error.problemas, [{ variable: "DB_PASSWORD", motivo: "falta" }]);
  });

  test("CFG-04: Dado varios problemas, cuando se valida, entonces los lista todos sin mostrar secretos", () => {
    const secreto = "corto";
    const error = errorDe({
      ...entornoValido,
      DB_HOST: undefined,
      REDIS_URL: undefined,
      JWT_SECRET: secreto,
      ADMIN_EMAIL: "no-es-correo"
    });

    assert.deepEqual(error.problemas.map((p) => p.variable).sort(), [
      "ADMIN_EMAIL",
      "DB_HOST",
      "JWT_SECRET",
      "REDIS_URL"
    ]);
    assert.match(error.message, /JWT_SECRET: debe tener al menos 32 caracteres/);
    assert.equal(error.message.split("\n").filter((l) => l.startsWith("  - ")).length, 4);
    assert.ok(!error.message.includes(secreto), "no debe mostrar el valor del secreto");
  });

  test("CFG-05: Dado un entorno completo, cuando se valida, entonces aplica los valores por defecto", () => {
    const env = parseEnv(entornoValido);

    assert.equal(env.PORT, 8080);
    assert.equal(env.NODE_ENV, "development");
    assert.equal(env.DB_PORT, 5432);
    assert.equal(env.DB_SSL, false);
    assert.equal(env.JWT_SECRET, entornoValido.JWT_SECRET);
  });
});

test('HU-26: Jitsi habilitado exige un secreto de eventos propio y distinto', () => {
  const configuracion = { ...entornoValido, jitsiHabilitado: 'true', jitsiDominio: 'localhost', jitsiDireccion: 'http://localhost:8000', jitsiAplicacion: 'gestioncapa', jitsiSecreto: 'secretoExclusivoJitsiMasDe32Caracteres123', jitsiEventosSecreto: 'secretoEventosJitsiDistintoMasDe32Caracteres' };
  assert.equal(parseEnv(configuracion).jitsiEventosSecreto, configuracion.jitsiEventosSecreto);
  assert.match(errorDe({ ...configuracion, jitsiEventosSecreto: undefined }).message, /jitsiEventosSecreto/);
  assert.match(errorDe({ ...configuracion, jitsiEventosSecreto: 'corto' }).message, /jitsiEventosSecreto/);
  for (const repetido of [configuracion.jitsiSecreto, entornoValido.JWT_SECRET, entornoValido.QR_SECRET]) {
    assert.match(errorDe({ ...configuracion, jitsiEventosSecreto: repetido }).message, /jitsiEventosSecreto.*distinto/);
  }
  assert.equal(parseEnv({ ...entornoValido, jitsiHabilitado: 'false' }).jitsiEventosSecreto, undefined);
});

test('Jitsi admite HTTP local en desarrollo y exige HTTPS en producción', () => {
  const configuracion = { ...entornoValido, jitsiHabilitado: 'true', jitsiDominio: 'localhost', jitsiDireccion: 'http://localhost:8000', jitsiAplicacion: 'gestioncapa', jitsiSecreto: 'secretoExclusivoJitsiMasDe32Caracteres123', jitsiEventosSecreto: 'secretoEventosJitsiDistintoMasDe32Caracteres' };
  assert.equal(parseEnv(configuracion).jitsiDireccion, 'http://localhost:8000');
  assert.match(errorDe({ ...configuracion, ...entornoProduccion }).message, /jitsiDireccion: producción requiere HTTPS/);
  assert.match(errorDe({ ...configuracion, jitsiDominio: 'meet.empresa.pe', jitsiDireccion: 'http://meet.empresa.pe' }).message, /debe usar HTTPS/);
  assert.equal(parseEnv({ ...configuracion, ...entornoProduccion, jitsiDominio: 'meet.empresa.pe', jitsiDireccion: 'https://meet.empresa.pe' }).jitsiHabilitado, true);
  assert.match(errorDe({ ...configuracion, jitsiSecreto: entornoValido.JWT_SECRET }).message, /debe ser distinto/);
});

test("producción exige el origen HTTPS y un proxy de confianza incluso sin Google", () => {
  for (const FRONTEND_URL of ["http://aula.example.org", "https://aula.example.org/ruta", "https://usuario@aula.example.org"]) {
    assert.match(errorDe({ ...entornoValido, ...entornoProduccion, FRONTEND_URL }).message, /FRONTEND_URL/);
  }
  assert.match(errorDe({ ...entornoValido, ...entornoProduccion, proxyHttpsConfiable: undefined }).message, /proxyHttpsConfiable/);
  assert.equal(parseEnv({ ...entornoValido, ...entornoProduccion }).FRONTEND_URL, entornoProduccion.FRONTEND_URL);
});

test('HU-51: el origen público del catálogo exige HTTPS sin ruta y admite loopback fuera de producción', () => {
  for (const origen of ['http://catalogo.example.org', 'https://catalogo.example.org/ruta', 'https://usuario:clave@catalogo.example.org', 'texto']) {
    assert.match(errorDe({ ...entornoValido, catalogoOrigenPublico: origen }).message, /catalogoOrigenPublico/, origen);
  }
  assert.equal(parseEnv({ ...entornoValido, catalogoOrigenPublico: 'https://catalogo.example.org' }).catalogoOrigenPublico, 'https://catalogo.example.org');
  assert.ok(parseEnv({ ...entornoValido, catalogoOrigenPublico: 'http://127.0.0.1:4174' }));
  assert.match(errorDe({ ...entornoValido, NODE_ENV: 'production', catalogoOrigenPublico: 'http://127.0.0.1:4174' }).message, /catalogoOrigenPublico/);
});

test('HU-56: el origen de la web del CPPP es opcional y en producción exige HTTPS sin ruta', () => {
  const produccion = { ...entornoValido, ...entornoProduccion };
  assert.equal(parseEnv(produccion).webCpppOrigen, undefined);
  assert.equal(parseEnv({ ...produccion, webCpppOrigen: 'https://www.example.org' }).webCpppOrigen, 'https://www.example.org');
  assert.equal(parseEnv({ ...entornoValido, webCpppOrigen: 'http://localhost:4174' }).webCpppOrigen, 'http://localhost:4174');
  for (const webCpppOrigen of ['http://localhost:4174', 'https://www.example.org/cursos', 'https://usuario@www.example.org', '*']) {
    assert.match(errorDe({ ...produccion, webCpppOrigen }).message, /webCpppOrigen/);
  }
});
