import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AsistenciaPuertaTransaccion, AsistenciaPuertaRepository } from "../src/repositories/asistencia/asistenciaPuertaRepository.js";
import { crearAsistenciaPuertaService } from "../src/services/asistencia/asistenciaPuertaService.js";
import { crearCredencialAsistenciaService } from "../src/services/asistencia/credencialAsistenciaService.js";
import { emitirQrPersonal, verificarQrPersonal } from "../src/services/qr/qrPersonal.js";
import { ErrorAplicacion } from "../src/shared/errorAplicacion.js";

const secreto = "secreto-sintetico-para-pruebas-de-asistencia";
const hora = "2026-12-13T09:00:00-05:00";
const actor = { id: 7, role: "instructor" as const };
const participante = { id: "20", nombre: "Prueba", dniParcial: "•••• 1234" };
type Acceso = NonNullable<Awaited<ReturnType<AsistenciaPuertaTransaccion["acceso"]>>>;
const clase: Acceso = {
  id: "1", nombre: "Sesión", fecha: "2026-12-13", horaInicio: "09:00", lugar: "Sala", curso: null,
  operador: true, instructorId: "7", estado: "PROGRAMADA", virtual: false, cursoCerrado: false
};

function servicio(cambios: Partial<AsistenciaPuertaTransaccion> = {}) {
  const tx: AsistenciaPuertaTransaccion = {
    acceso: async () => clase,
    conteos: async () => ({ inscritos: 0, presentes: 0 }),
    recientes: async () => [],
    buscarDni: async () => [],
    idDeCredencial: async () => participante.id,
    inscrito: async () => participante,
    registrar: async () => ({ marcaId: "40", horaRegistro: hora }),
    marcaAnterior: async () => ({ horaRegistro: hora }),
    rectificar: async () => false,
    ...cambios
  };
  const repositorio: AsistenciaPuertaRepository = {
    sesionesDelegadas: async () => [],
    enClaseBloqueada: async (claseId, trabajo) => trabajo(tx)
  };
  return crearAsistenciaPuertaService(repositorio, secreto);
}

async function rechazo(promesa: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promesa, error => {
    assert.ok(error instanceof ErrorAplicacion);
    assert.equal(error.status, status);
    assert.equal(error.code, code);
    return true;
  });
}

test("B5: puerta inválida, inexistente o sin operador mantiene errores de acceso", async () => {
  await rechazo(Promise.resolve().then(() => servicio().contexto(null, actor)), 404, "CLASE_NO_EXISTE");
  await rechazo(servicio({ acceso: async () => undefined }).contexto(1, actor), 404, "CLASE_NO_EXISTE");
  await rechazo(servicio({ acceso: async () => ({ ...clase, operador: false }) }).contexto(1, actor), 403, "SIN_PERMISO");
});

for (const [cambio, codigo] of [
  [{ estado: "CANCELADA" as const }, "CLASE_CANCELADA"],
  [{ virtual: true }, "SESION_VIRTUAL"],
  [{ cursoCerrado: true }, "CURSO_CERRADO"]
] as const) {
  test(`B5: ${codigo} impide marcar desde la puerta`, async () => {
    await rechazo(servicio({ acceso: async () => ({ ...clase, ...cambio }) })
      .registrar(1, actor, { participanteId: "20" }), 409, codigo);
  });
}

test("B5: contexto vacío y búsqueda sin coincidencia no inventan identidades", async () => {
  const puerta = servicio();
  const contexto = await puerta.contexto(1, actor);
  assert.deepEqual({ presentes: contexto.presentes, inscritos: contexto.inscritos, recientes: contexto.recientes },
    { presentes: 0, inscritos: 0, recientes: [] });
  assert.equal(contexto.verListaCompleta, true);
  assert.equal((await puerta.contexto(1, { id: 8, role: "instructor" })).verListaCompleta, false);
  assert.equal((await puerta.contexto(1, { id: 8, role: "admin" })).verListaCompleta, true);
  assert.deepEqual(await puerta.buscarDni(1, actor, "00000000"), { resultados: [] });
  assert.deepEqual(await puerta.delegadas(7), []);
});

test("B5: firma personal alterada o credencial ausente se rechaza", async () => {
  const token = emitirQrPersonal(randomUUID(), secreto);
  await rechazo(servicio().registrar(1, actor, { token: `${token}x` }), 422, "QR_PERSONAL_INVALIDO");
  await rechazo(servicio({ idDeCredencial: async () => undefined }).registrar(1, actor, { token }), 422, "QR_PERSONAL_INVALIDO");
});

test("B5: no inscrito recibe error sin perfil ni detalles del participante", async () => {
  const puerta = servicio({ inscrito: async () => undefined });
  await assert.rejects(puerta.registrar(1, actor, { participanteId: "20" }), error => {
    assert.ok(error instanceof ErrorAplicacion);
    assert.equal(error.code, "NO_INSCRITO");
    assert.ok(!JSON.stringify(error).includes(participante.nombre));
    return true;
  });
});

test("B5: DNI y QR personal devuelven la marca persistida y el método correcto", async () => {
  const puerta = servicio();
  assert.deepEqual(await puerta.registrar(1, actor, { participanteId: "20" }), {
    marcaId: "40", horaRegistro: hora, participante, metodo: "DNI"
  });
  assert.deepEqual(await puerta.registrar(1, actor, { token: emitirQrPersonal(randomUUID(), secreto) }), {
    marcaId: "40", horaRegistro: hora, participante, metodo: "QR"
  });
});

test("B3: conflicto conserva la hora anterior; una rectificación concurrente exige confirmar", async () => {
  const duplicada = servicio({ registrar: async () => null });
  await assert.rejects(duplicada.registrar(1, actor, { participanteId: "20" }), error => {
    assert.ok(error instanceof ErrorAplicacion);
    assert.equal(error.code, "ASISTENCIA_YA_REGISTRADA");
    assert.deepEqual(error.extra.details, { participante, horaRegistro: hora });
    return true;
  });
  const rectificada = servicio({ registrar: async () => null, marcaAnterior: async () => undefined });
  await rechazo(rectificada.registrar(1, actor, { participanteId: "20" }), 409, "ASISTENCIA_CAMBIO");
});

test("B5: deshacer solo acepta una marca rectificable", async () => {
  const puerta = servicio({ rectificar: async marcaId => marcaId === "40" });
  assert.equal(await puerta.deshacer(1, actor, "40"), undefined);
  await rechazo(puerta.deshacer(1, actor, "41"), 409, "MARCA_NO_RECTIFICABLE");
});

test("B5: credencial sin cuenta elegible conserva 403", async () => {
  const miQr = crearCredencialAsistenciaService(async () => null, secreto);
  await rechazo(miQr(20), 403, "SIN_PERMISO");
});

test("B5: credencial firma identidad estable y conserva perfil mínimo y nulos", async () => {
  const identificador = randomUUID();
  const perfil = { nombre: "Prueba", dniParcial: null, habilitado: false, proximaSesion: null };
  const miQr = crearCredencialAsistenciaService(async () => ({ identificador, ...perfil }), secreto);
  const primera = await miQr(20);
  assert.deepEqual(primera, { ...perfil, token: emitirQrPersonal(identificador, secreto) });
  assert.deepEqual(await miQr(20), primera);
  assert.equal(verificarQrPersonal(primera.token, secreto), identificador);
  assert.ok(!("identificador" in primera));
});
