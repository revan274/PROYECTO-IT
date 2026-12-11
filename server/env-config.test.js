// Configuración numérica del entorno: nunca NaN, nunca un límite que desaparece.
//
// El patrón anterior convertía un valor mal escrito en NaN, y un límite en NaN no limita:
// toda comparación contra NaN es false. Estas pruebas fijan que un error de tipeo en una
// variable de entorno caiga en el valor por defecto y se avise, en lugar de apagar el
// control en silencio.
//
// El último bloque cierra el círculo: comprueba la CONSECUENCIA, no solo el número. Que
// `leerEnteroDeEntorno` devuelva 300000 en vez de NaN importa porque con NaN el bloqueo de
// cuenta por intentos fallidos no se disparaba nunca.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';

import { leerEnteroDeEntorno, reiniciarAvisosDeEntorno } from './utils/env.js';

/** Captura los avisos en lugar de escribirlos en consola. */
function conAvisos() {
  const mensajes = [];
  return { mensajes, avisar: (m) => mensajes.push(m) };
}

function leer(valorCrudo, opciones = {}) {
  reiniciarAvisosDeEntorno();
  const { mensajes, avisar } = conAvisos();
  const valor = leerEnteroDeEntorno('VAR_DE_PRUEBA', {
    porDefecto: 100,
    env: { VAR_DE_PRUEBA: valorCrudo },
    avisar,
    ...opciones,
  });
  return { valor, mensajes };
}

describe('leerEnteroDeEntorno — valores válidos se respetan', () => {
  test('un entero en texto se usa tal cual', () => {
    assert.equal(leer('250').valor, 250);
  });

  test('un decimal se trunca, como antes', () => {
    assert.equal(leer('250.9').valor, 250);
  });

  test('espacios alrededor no estorban', () => {
    assert.equal(leer('  250  ').valor, 250);
  });

  test('notación científica sigue siendo un número', () => {
    assert.equal(leer('5e6').valor, 5_000_000);
  });

  test('no avisa cuando el valor es válido', () => {
    assert.deepEqual(leer('250').mensajes, []);
  });
});

describe('leerEnteroDeEntorno — ausencia no es error', () => {
  test('sin definir devuelve el valor por defecto en silencio', () => {
    reiniciarAvisosDeEntorno();
    const { mensajes, avisar } = conAvisos();
    const valor = leerEnteroDeEntorno('NO_DEFINIDA', { porDefecto: 42, env: {}, avisar });
    assert.equal(valor, 42);
    assert.deepEqual(mensajes, [], 'no definir una variable opcional no merece un aviso');
  });

  test('cadena vacía o solo espacios devuelven el valor por defecto en silencio', () => {
    for (const crudo of ['', '   ', '\t']) {
      const { valor, mensajes } = leer(crudo);
      assert.equal(valor, 100, `"${crudo}" debe caer al valor por defecto`);
      assert.deepEqual(mensajes, []);
    }
  });

  test('null y undefined devuelven el valor por defecto', () => {
    assert.equal(leer(undefined).valor, 100);
    assert.equal(leer(null).valor, 100);
  });
});

describe('leerEnteroDeEntorno — un valor mal escrito cae al defecto, no a NaN', () => {
  // Estos son los valores que un operador escribe de verdad en un panel de Railway.
  const malEscritos = ['5MB', '900 000', '12 tickets', '15 min', 'null', 'abc', 'NaN', '1,5', '#30'];

  test('ninguna entrada inválida produce NaN', () => {
    for (const crudo of malEscritos) {
      const { valor } = leer(crudo);
      assert.ok(Number.isFinite(valor), `"${crudo}" produjo un valor no finito: ${valor}`);
      assert.equal(valor, 100, `"${crudo}" debe caer al valor por defecto`);
    }
  });

  test('avisa nombrando la variable y el valor recibido', () => {
    const { mensajes } = leer('5MB');
    assert.equal(mensajes.length, 1);
    assert.match(mensajes[0], /VAR_DE_PRUEBA/);
    assert.match(mensajes[0], /5MB/);
    assert.match(mensajes[0], /100/, 'el aviso debe decir qué valor se usó en su lugar');
  });

  test('avisa una sola vez por variable, no en cada lectura', () => {
    reiniciarAvisosDeEntorno();
    const { mensajes, avisar } = conAvisos();
    const env = { RUIDOSA: 'x' };
    for (let i = 0; i < 5; i++) {
      leerEnteroDeEntorno('RUIDOSA', { porDefecto: 1, env, avisar });
    }
    assert.equal(mensajes.length, 1, 'un arranque no debe repetir el mismo aviso');
  });

  test('el valor por defecto se devuelve entero, aunque el piso sea mayor', () => {
    // Ante un valor inválido NO se recorta al piso: eso escondería el error de
    // configuración detrás de un número que parece intencional.
    const { valor } = leer('5MB', { porDefecto: 5 * 1024 * 1024, min: 64 * 1024 });
    assert.equal(valor, 5 * 1024 * 1024);
  });
});

describe('leerEnteroDeEntorno — piso y techo se mantienen como antes', () => {
  test('un número válido por debajo del piso se recorta al piso', () => {
    // Comportamiento idéntico al Math.max(piso, ...) anterior: el operador quiso un valor
    // bajo y recibe el más bajo que es seguro.
    assert.equal(leer('3', { min: 10 }).valor, 10);
  });

  test('un número válido por encima del techo se recorta al techo', () => {
    assert.equal(leer('99999', { max: 65535 }).valor, 65535);
  });

  test('un negativo o un cero se recortan al piso', () => {
    assert.equal(leer('-5', { min: 1 }).valor, 1);
    assert.equal(leer('0', { min: 1 }).valor, 1);
  });

  test('sin piso ni techo un negativo válido se respeta', () => {
    assert.equal(leer('-5').valor, -5);
  });
});

describe('consecuencia: los límites que antes desaparecían ahora limitan', () => {
  test('PG_POOL_MAX usa 4 ante un valor inválido y limita el rango de 1 a 20', () => {
    for (const [crudo, esperado] of [['4 conexiones', 4], ['50', 20], ['0', 1]]) {
      assert.equal(leerEnteroDeEntorno('PG_POOL_MAX', {
        porDefecto: 4,
        min: 1,
        max: 20,
        env: { PG_POOL_MAX: crudo },
        avisar: () => {},
      }), esperado);
    }
  });

  test('un tope de adjuntos mal escrito sigue rechazando un archivo enorme', () => {
    // Antes: Math.max(64*1024, Math.trunc(Number('5MB'))) => NaN, y
    // `contentBuffer.length > NaN` es false, así que se aceptaba cualquier tamaño.
    const tope = leerEnteroDeEntorno('TICKET_ATTACHMENT_MAX_BYTES', {
      porDefecto: 5 * 1024 * 1024,
      min: 64 * 1024,
      env: { TICKET_ATTACHMENT_MAX_BYTES: '5MB' },
      avisar: () => {},
    });
    const cincoGigas = 5 * 1024 ** 3;
    assert.ok(cincoGigas > tope, 'un archivo de 5 GB debe superar el tope y ser rechazado');
    assert.ok(1024 <= tope, 'un archivo chico debe seguir pasando');
  });

  test('un max de rate limit mal escrito sigue siendo un número que compara', () => {
    // Antes: rateLimit({ max: NaN }) nunca respondía 429, porque `hits > NaN` es false.
    const max = leerEnteroDeEntorno('RATE_LIMIT_MAX', {
      porDefecto: 240,
      min: 60,
      env: { RATE_LIMIT_MAX: '240 req/min' },
      avisar: () => {},
    });
    assert.equal(max, 240);
    assert.ok(241 > max, 'la petición 241 debe superar el límite');
  });

  test('una ventana de bloqueo mal escrita vuelve a disparar el bloqueo de cuenta', () => {
    // Esta es la que más importaba. Con AUTH_LOGIN_LOCK_MS mal escrito, LOGIN_LOCK_MS y
    // LOGIN_TRACK_WINDOW_MS quedaban en NaN; createAuthPersistence los saneaba a 1 ms, la
    // ventana estaba siempre vencida, el contador se reiniciaba en cada fallo y el bloqueo
    // nunca llegaba al umbral. Medido antes del arreglo: 12 fallos, cero bloqueos.
    const lockMs = leerEnteroDeEntorno('AUTH_LOGIN_LOCK_MS', {
      porDefecto: 15 * 60 * 1000,
      min: 60_000,
      env: { AUTH_LOGIN_LOCK_MS: '15 min' },
      avisar: () => {},
    });
    const trackWindowMs = Math.max(lockMs, leerEnteroDeEntorno('AUTH_LOGIN_TRACK_WINDOW_MS', {
      porDefecto: 30 * 60 * 1000,
      min: 60_000,
      env: { AUTH_LOGIN_TRACK_WINDOW_MS: '30 minutos' },
      avisar: () => {},
    }));
    const maxAttempts = 5;

    // Réplica de bumpAttempt (server/modules/auth-persistence.js) con esos valores.
    const bump = (actual, ahora) => {
      const vencida = !actual || ahora - Number(actual.windowStartedAt || 0) > trackWindowMs;
      const siguiente = vencida
        ? { count: 1, windowStartedAt: ahora, lockedUntil: 0 }
        : { ...actual, count: Number(actual.count || 0) + 1 };
      if (siguiente.count >= maxAttempts) {
        siguiente.lockedUntil = ahora + lockMs;
        siguiente.count = 0;
        siguiente.windowStartedAt = ahora;
      }
      return siguiente;
    };

    let estado = null;
    let primerBloqueo = null;
    for (let intento = 1; intento <= 12; intento++) {
      const ahora = intento * 1000;
      estado = bump(estado, ahora);
      if (primerBloqueo === null && estado.lockedUntil > ahora) primerBloqueo = intento;
    }

    assert.ok(Number.isFinite(lockMs) && Number.isFinite(trackWindowMs));
    assert.equal(primerBloqueo, maxAttempts, 'el bloqueo debe dispararse al 5º intento fallido');
  });

  test('un tamaño de página mal escrito ya no vacía todos los listados', () => {
    // Antes: PAGINATION_DEFAULT_SIZE mal escrito daba NaN, y como MAX usa DEFAULT de piso,
    // la cadena propagaba NaN aunque MAX estuviera bien. Resultado: `Math.min(x, NaN)` da
    // NaN y `rows.slice(0, NaN)` da [], así que todo endpoint paginado devolvía cero filas.
    const porDefectoTamano = leerEnteroDeEntorno('PAGINATION_DEFAULT_SIZE', {
      porDefecto: 25,
      min: 10,
      env: { PAGINATION_DEFAULT_SIZE: '25 filas' },
      avisar: () => {},
    });
    const techo = Math.max(porDefectoTamano, leerEnteroDeEntorno('PAGINATION_MAX_SIZE', {
      porDefecto: 100,
      min: 10,
      env: { PAGINATION_MAX_SIZE: '100' },
      avisar: () => {},
    }));
    const pageSize = Math.min(Math.max(porDefectoTamano, 1), techo);

    assert.ok(Number.isFinite(pageSize), 'un NaN acá vacía todos los listados');
    assert.equal(pageSize, 25);
    assert.equal(Array.from({ length: 80 }, (_, i) => i).slice(0, pageSize).length, 25);
  });

  test('un umbral de intentos mal escrito no bloquea al primer fallo', () => {
    // Este fallaba al revés: createAuthPersistence saneaba el NaN con `Number(x) || 1` y el
    // umbral quedaba en 1, bloqueando 15 minutos a quien se equivocó una sola vez.
    const umbral = leerEnteroDeEntorno('AUTH_LOGIN_MAX_ATTEMPTS', {
      porDefecto: 5,
      min: 3,
      env: { AUTH_LOGIN_MAX_ATTEMPTS: '5 intentos' },
      avisar: () => {},
    });
    // Réplica del saneo de createAuthPersistence: con un valor finito ya no lo altera.
    assert.equal(Math.max(1, Math.trunc(Number(umbral) || 1)), 5);
    assert.ok(umbral >= 3, 'el umbral nunca debe bajar de 3');
  });
});
