// Lectura de configuración numérica desde el entorno.
//
// El patrón anterior repetido en todo el servidor era:
//
//   Math.max(piso, Math.trunc(Number(process.env.X || porDefecto)))
//
// y tenía un agujero: `|| porDefecto` solo cubre `''` y `undefined`. Un valor mal escrito
// —`5MB`, `900 000`, `12 tickets`— pasa el `||`, `Number()` da NaN, `Math.trunc(NaN)` da NaN
// y `Math.max(piso, NaN)` da NaN. Desde ahí toda comparación contra NaN es `false`, así que
// el límite no caía al valor por defecto: DESAPARECÍA. Medido sobre este repositorio, un
// tope de adjuntos en NaN aceptaba 5 GB, un `max` en NaN dejaba a express-rate-limit sin
// tirar un solo 429, y una ventana de bloqueo en NaN hacía que el bloqueo de cuenta por
// intentos fallidos nunca se disparara. Ninguno de esos fallos emitía un mensaje.
//
// Esta función fija tres propiedades:
//
//   1. Valida con `Number.isFinite` DESPUÉS de `Number()`/`Math.trunc`, nunca con `||`.
//   2. Ante un valor inválido devuelve el valor POR DEFECTO, no el piso. Recortar `5MB` al
//      piso de 64 KB sería casi tan incorrecto como NaN, y además escondería el error.
//      Un número válido pero por debajo del piso sí se recorta al piso, como antes: ahí el
//      operador expresó una intención y se le da el valor más bajo que es seguro.
//   3. Avisa una vez por consola nombrando la variable y el valor recibido. Un error de
//      configuración acá era invisible hasta que alguien lo aprovechaba.
//
// `server/modules/sla-watcher.js` (`leerMinutosDeAviso`) ya hacía esto bien y fue el modelo.
//
// Sin imports a propósito: la usan `index.js`, `utils/helpers.js`, `store.js` y
// `modules/mailer.js`, y `helpers.js` ya importa de `store.js`. Cualquier dependencia acá
// crearía un ciclo.

const yaAvisados = new Set();

/** Solo para las pruebas: permite verificar el aviso más de una vez. */
export function reiniciarAvisosDeEntorno() {
  yaAvisados.clear();
}

/**
 * Lee un entero de configuración del entorno, o devuelve `porDefecto` si no es un número
 * válido. Nunca devuelve NaN.
 *
 * @param {string} nombre Nombre de la variable de entorno, usado también en el aviso.
 * @param {object} opciones
 * @param {number} opciones.porDefecto Valor cuando la variable falta o es inválida.
 * @param {number} [opciones.min] Piso: un número válido por debajo se recorta a este valor.
 * @param {number} [opciones.max] Techo: un número válido por encima se recorta a este valor.
 * @param {object} [opciones.env] Fuente de variables; por defecto `process.env`.
 * @param {(mensaje: string) => void} [opciones.avisar] Canal del aviso; por defecto consola.
 */
export function leerEnteroDeEntorno(nombre, {
  porDefecto,
  min = Number.MIN_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
  env = process.env,
  avisar = (mensaje) => console.warn(mensaje),
} = {}) {
  const crudo = env?.[nombre];

  // Ausente o vacío no es un error de configuración: es el caso normal de "no lo definí".
  if (crudo === undefined || crudo === null || String(crudo).trim() === '') {
    return porDefecto;
  }

  const parsed = Math.trunc(Number(crudo));
  if (!Number.isFinite(parsed)) {
    if (!yaAvisados.has(nombre)) {
      yaAvisados.add(nombre);
      avisar(
        `[CONFIG] ${nombre}="${crudo}" no es un número válido; se usa ${porDefecto}. `
        + 'Revisá la variable: un valor con unidades o espacios no se interpreta.',
      );
    }
    return porDefecto;
  }

  return Math.min(Math.max(parsed, min), max);
}
