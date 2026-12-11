// A quién llega un aviso, y qué direcciones se aceptan como destinatario.
//
// Los avisos de ticket llevan descripción, activo, sucursal, solicitante y fecha límite:
// contenido que `filterTicketsForUser` no le muestra a un solicitante. Así que "a quién se
// le manda" es una frontera de datos, no una comodidad, y por eso vive en pruebas propias.
//
// Dos defectos que estas pruebas fijan cerrados:
//
//   1. El vigilante de SLA buscaba al responsable comparando el NOMBRE cuando el ticket no
//      traía `asignadoAId` —los expedientes legados no lo traen— y entregaba el aviso al
//      primer usuario con ese nombre que tuviera correo, sin mirar rol ni si estaba activo.
//      Un solicitante homónimo recibía el ticket de otro.
//   2. `isValidEmail` solo rechazaba espacios, así que aceptaba una coma dentro de la
//      dirección. Los destinatarios se unen con ", " y nodemailer PARSEA esa cadena, de modo
//      que "luis,fuga@externo.com" se convertía en dos destinatarios reales.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';

import { isValidEmail } from './utils/helpers.js';
import { revisarSlaUnaVez } from './modules/sla-watcher.js';
import { MOTIVOS } from './modules/ticket-notifications.js';

const MINUTO = 60_000;
// Miércoles 9 de septiembre de 2026, 10:00 en America/Mexico_City: dentro de la jornada.
const MIERCOLES_10H = Date.parse('2026-09-09T16:00:00.000Z');

function ticketPorVencer(extra = {}) {
  return {
    id: 501,
    estado: 'Abierto',
    prioridad: 'ALTA',
    descripcion: 'Impresora fiscal desconectada en caja 3',
    activoTag: 'POS-001',
    sucursal: 'TJ01',
    solicitadoPor: 'Ana Ruiz',
    fechaLimite: new Date(MIERCOLES_10H + 30 * MINUTO).toISOString(),
    ...extra,
  };
}

function ledgerQueConcede() {
  return {
    async iniciar(id, tipo) { return { acquired: true, token: `${id}:${tipo}` }; },
    async marcarEnviada() { return true; },
    async marcarFallida() { return true; },
  };
}

/** Corre una pasada del vigilante y devuelve los destinatarios de cada aviso enviado. */
async function destinatariosDeLosAvisos(users, tickets) {
  const envios = [];
  await revisarSlaUnaVez({
    leerDb: async () => ({ users, tickets }),
    ledger: ledgerQueConcede(),
    ahoraMs: MIERCOLES_10H,
    enviar: async ({ destinatarios, motivo }) => {
      envios.push({ destinatarios, motivo });
      return { ok: true };
    },
    log: () => {},
  });
  return envios;
}

const TECNICO = {
  id: 10, nombre: 'Luis Pérez', username: 'lperez', rol: 'tecnico',
  email: 'lperez@gigantes.mx', activo: true, departamento: 'IT',
};

describe('vigilante de SLA: el aviso no sale del equipo de atención', () => {
  test('un solicitante homónimo del responsable NO recibe el ticket', async () => {
    // El caso que motivó el arreglo. Ticket legado: trae `asignadoA` con el nombre, pero no
    // `asignadoAId`, así que el vigilante caía a comparar nombres. Si el solicitante aparece
    // antes en la lista, se llevaba descripción, activo, sucursal y solicitante de un ticket
    // que no es suyo.
    const solicitanteHomonimo = {
      id: 99, nombre: 'Luis Pérez', username: 'lperez2', rol: 'solicitante',
      email: 'otro.luis@gigantes.mx', activo: true,
    };
    const envios = await destinatariosDeLosAvisos(
      [solicitanteHomonimo, TECNICO],
      [ticketPorVencer({ asignadoA: 'Luis Pérez' })],
    );

    assert.equal(envios.length, 1);
    assert.ok(
      !envios[0].destinatarios.includes('otro.luis@gigantes.mx'),
      'el solicitante homónimo no debe figurar entre los destinatarios',
    );
  });

  test('un técnico desactivado homónimo tampoco recibe el ticket', async () => {
    const tecnicoInactivo = {
      id: 98, nombre: 'Luis Pérez', username: 'lperez3', rol: 'tecnico',
      email: 'baja@gigantes.mx', activo: false,
    };
    const envios = await destinatariosDeLosAvisos(
      [tecnicoInactivo, TECNICO],
      [ticketPorVencer({ asignadoA: 'Luis Pérez' })],
    );

    assert.ok(!envios[0].destinatarios.includes('baja@gigantes.mx'));
  });

  test('el responsable legítimo por nombre sí recibe el aviso', async () => {
    // El arreglo no debe apagar el aviso: cuando el homónimo no existe y quien coincide por
    // nombre sí puede atender tickets, el aviso le llega a él y solo a él.
    const envios = await destinatariosDeLosAvisos(
      [TECNICO],
      [ticketPorVencer({ asignadoA: 'Luis Pérez' })],
    );

    assert.deepEqual(envios[0].destinatarios, ['lperez@gigantes.mx']);
    assert.equal(envios[0].motivo, MOTIVOS.POR_VENCER);
  });

  test('el responsable por id recibe el aviso', async () => {
    const envios = await destinatariosDeLosAvisos(
      [TECNICO],
      [ticketPorVencer({ asignadoA: 'Luis Pérez', asignadoAId: 10 })],
    );

    assert.deepEqual(envios[0].destinatarios, ['lperez@gigantes.mx']);
  });

  test('un responsable por id que ya no puede atender no recibe el aviso', async () => {
    // Si al responsable le cambiaron el rol o lo desactivaron después de la asignación,
    // avisarle no sirve de nada: el ticket tiene que volver a quien pueda tomarlo.
    const exTecnico = { ...TECNICO, rol: 'solicitante' };
    const otroTecnico = {
      id: 11, nombre: 'Marta Díaz', username: 'mdiaz', rol: 'tecnico',
      email: 'mdiaz@gigantes.mx', activo: true,
    };
    const envios = await destinatariosDeLosAvisos(
      [exTecnico, otroTecnico],
      [ticketPorVencer({ asignadoA: 'Luis Pérez', asignadoAId: 10 })],
    );

    assert.ok(!envios[0].destinatarios.includes('lperez@gigantes.mx'));
    assert.deepEqual(envios[0].destinatarios, ['mdiaz@gigantes.mx'], 'cae a la difusión');
  });

  test('sin responsable válido, el aviso va a la difusión del equipo de atención', async () => {
    const solicitante = {
      id: 97, nombre: 'Ana Ruiz', username: 'aruiz', rol: 'solicitante',
      email: 'aruiz@gigantes.mx', activo: true,
    };
    const envios = await destinatariosDeLosAvisos(
      [solicitante, TECNICO],
      [ticketPorVencer({ asignadoA: '' })],
    );

    assert.deepEqual(envios[0].destinatarios, ['lperez@gigantes.mx']);
    assert.ok(!envios[0].destinatarios.includes('aruiz@gigantes.mx'));
  });
});

describe('isValidEmail: una dirección no puede esconder otra', () => {
  test('rechaza los separadores de lista de direcciones', async () => {
    // nodemailer une los destinatarios con ", " y parsea esa cadena, así que cualquiera de
    // estos caracteres dentro de una dirección puede convertirla en varias. Comprobado
    // ejecutando nodemailer: "a,evil@bad.com" salía en el sobre como evil@bad.com.
    for (const valor of [
      'luis,fuga@externo.com',
      'a;b@x.com',
      'a:b@x.com',
      'a<b@x.com',
      'a>b@x.com',
      'a(b@x.com',
      'a)b@x.com',
      'a"b@x.com',
      'a[b@x.com',
      'a]b@x.com',
      'a\\b@x.com',
    ]) {
      assert.equal(isValidEmail(valor), false, `debe rechazar ${JSON.stringify(valor)}`);
    }
  });

  test('sigue rechazando espacios, saltos de línea y lo que no es una dirección', () => {
    for (const valor of ['a b@x.com', 'a\nb@x.com', 'sin-arroba.com', '', '   ', null, undefined]) {
      assert.equal(isValidEmail(valor), false);
    }
  });

  test('sigue aceptando las direcciones legítimas', () => {
    // El arreglo no debe rechazar formas válidas: apóstrofo, plus-addressing, subdominios,
    // guiones y guión bajo. Si esto falla, el patrón quedó demasiado estricto.
    for (const valor of [
      'luis@x.com',
      'juan.perez@sub.dominio.com.mx',
      'a+etiqueta@x.co',
      'usuario-con_guion@mi-dominio.com',
      "o'brien@x.com",
      'UPPER.Case@Dominio.COM',
    ]) {
      assert.equal(isValidEmail(valor), true, `debe aceptar ${JSON.stringify(valor)}`);
    }
  });

  test('respeta el tope de 254 caracteres', () => {
    const largo = `${'a'.repeat(240)}@dominio.com`;
    assert.equal(largo.length <= 254, true);
    assert.equal(isValidEmail(largo), true);
    assert.equal(isValidEmail(`${'a'.repeat(250)}@dominio.com`), false);
  });
});
