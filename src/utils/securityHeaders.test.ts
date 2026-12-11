// El contrato de public/_headers.
//
// El CSP de helmet (server/index.js) solo cubre las respuestas de la API, que vive en otro
// origen. El documento que ejecuta el JS lo sirve Cloudflare Workers Assets, y sus cabeceras
// salen de public/_headers — un archivo de texto que nadie compila, nadie tipa y que por lo
// tanto puede desincronizarse del código sin que falle nada.
//
// Estas pruebas atacan las dos formas en que ese archivo se rompe en silencio:
//
//   1. Que DESAPAREZCA o pierda una directiva, dejando la app sin protección.
//   2. Que la app cambie y el CSP se quede viejo, rompiendo una funcionalidad. El caso
//      realista es mover la API a otro host: el CSP sigue apuntando al anterior y todas las
//      peticiones mueren por connect-src. Por eso las expectativas NO están hardcodeadas:
//      se derivan de index.html y de .env.production, las mismas fuentes que usa el build.
//
// Un CSP que rompe la app no protege nada, así que las pruebas cubren ambos lados.

// Los tres archivos entran por `?raw` y no con `node:fs`: `src/` se compila con
// tsconfig.app.json, que apunta al navegador (`types: ["vite/client"]`) y no conoce los
// módulos de Node. `?raw` está declarado por vite/client, así que `npx tsc -b` lo acepta.
import headers from '../../public/_headers?raw';
import indexHtml from '../../index.html?raw';
import themeInit from '../../public/theme-init.js?raw';
import { THEME_STORAGE_KEY } from '../constants/app';

import { describe, expect, test } from 'vitest';

/** Valor de una cabecera dentro del bloque `/*` de _headers. */
function valorDeCabecera(nombre: string): string {
  const linea = headers
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.toLowerCase().startsWith(`${nombre.toLowerCase()}:`));
  return linea ? linea.slice(nombre.length + 1).trim() : '';
}

/** Orígenes permitidos para una directiva del CSP. */
function directiva(nombre: string): string[] {
  const csp = valorDeCabecera('Content-Security-Policy');
  const encontrada = csp
    .split(';')
    .map((d) => d.trim())
    .find((d) => d === nombre || d.startsWith(`${nombre} `));
  if (!encontrada) return [];
  return encontrada.slice(nombre.length).trim().split(/\s+/).filter(Boolean);
}

describe('public/_headers existe y declara el bloque global', () => {
  test('el archivo tiene contenido y una regla /*', () => {
    expect(headers.length).toBeGreaterThan(0);
    expect(headers).toMatch(/^\/\*$/m);
  });

  test('están las cabeceras de seguridad que no son el CSP', () => {
    expect(valorDeCabecera('X-Content-Type-Options')).toBe('nosniff');
    expect(valorDeCabecera('X-Frame-Options')).toBe('DENY');
    expect(valorDeCabecera('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(valorDeCabecera('Strict-Transport-Security')).toContain('max-age=');
  });
});

describe('el CSP protege lo que tiene que proteger', () => {
  test('no permite scripts externos ni inline', () => {
    expect(directiva('script-src')).toEqual(["'self'"]);
  });

  test('index.html carga scripts por src y aplica el tema con un script clásico en el head', () => {
    const doc = new DOMParser().parseFromString(indexHtml, 'text/html');
    for (const script of doc.scripts) {
      expect(script.getAttribute('src')).toBeTruthy();
      expect(script.textContent?.trim()).toBe('');
    }

    const script = doc.head.querySelector('script[src="/theme-init.js"]');
    expect(script).not.toBeNull();
    for (const attribute of ['defer', 'async', 'type']) {
      expect(script?.hasAttribute(attribute)).toBe(false);
    }
    expect(themeInit).toContain(THEME_STORAGE_KEY);
  });

  test('connect-src está acotado: un XSS no puede exfiltrar el token a cualquier host', () => {
    // Es la directiva que importa para el token de sessionStorage.
    const permitidos = directiva('connect-src');
    expect(permitidos.length).toBeGreaterThan(0);
    expect(permitidos).not.toContain('*');
    expect(permitidos).not.toContain('https:');
  });

  test('la app no es enmarcable', () => {
    expect(directiva('frame-ancestors')).toEqual(["'none'"]);
  });

  test('no se puede cargar contenido embebido ni cambiar la base de las URLs', () => {
    expect(directiva('object-src')).toEqual(["'none'"]);
    expect(directiva('base-uri')).toEqual(["'self'"]);
    expect(directiva('form-action')).toEqual(["'self'"]);
  });

  test('hay un default-src que cierra lo no declarado', () => {
    expect(directiva('default-src')).toContain("'self'");
  });
});

describe('el CSP no rompe lo que la app usa — derivado del código, no hardcodeado', () => {
  test('el origen externo de connect-src es un origen https bien formado y sin path', () => {
    // LÍMITE CONOCIDO: lo que querría verificar acá es que este origen coincida con el
    // VITE_API_URL de .env.production, porque el fallo realista es mover la API de host y
    // olvidar el CSP. No se puede automatizar: Vite deniega importar archivos .env* (lo
    // comprobé, da "Denied ID ... .env.production?raw"), y src/constants/app.ts no tiene un
    // fallback de producción del que derivarlo — el valor sale solo del .env en build time.
    //
    // Entonces esta prueba verifica la FORMA, que es lo verificable, y public/_headers deja
    // anotada la dependencia para quien mueva el host. Si algún día hace falta, se puede
    // exponer el valor desde vitest.config.ts con loadEnv.
    const externos = directiva('connect-src').filter((o) => o.startsWith('http'));
    expect(externos.length, 'debe haber exactamente un origen externo para la API').toBe(1);

    const origen = externos[0];
    expect(origen).toMatch(/^https:\/\//);
    // El CSP matchea por ORIGEN, no por path: un /api sobrante no haría nada.
    expect(new URL(origen).origin, 'no debe llevar path').toBe(origen);
  });

  test('los orígenes de fuentes de index.html están permitidos', () => {
    const hostsDeFuentes = [...indexHtml.matchAll(/https:\/\/fonts\.[a-z]+\.com/g)]
      .map((m) => m[0]);
    expect(hostsDeFuentes.length, 'index.html debería pedir fuentes externas').toBeGreaterThan(0);

    // La hoja de estilos viene de googleapis; los woff2, de gstatic.
    if (hostsDeFuentes.includes('https://fonts.googleapis.com')) {
      expect(directiva('style-src')).toContain('https://fonts.googleapis.com');
    }
    if (hostsDeFuentes.includes('https://fonts.gstatic.com')) {
      expect(directiva('font-src')).toContain('https://fonts.gstatic.com');
    }
  });

  test("style-src permite 'unsafe-inline', que los reportes necesitan", () => {
    // No es un descuido: los reportes se escriben con document.write en un popup
    // about:blank que HEREDA este CSP, y cada uno lleva un <style> inline. Un _headers
    // estático no puede emitir nonces. Sin esto los tres reportes salen sin estilos.
    expect(directiva('style-src')).toContain("'unsafe-inline'");
  });

  test('img-src y media-src permiten data: y blob:, que el QR y los reportes usan', () => {
    // data: por el logo embebido y por canvas.toDataURL del QR; blob: por openPrintWindow
    // y las descargas CSV; media-src blob: por el <video> del escáner.
    expect(directiva('img-src')).toContain('data:');
    expect(directiva('img-src')).toContain('blob:');
    expect(directiva('media-src')).toContain('blob:');
  });

  test('worker-src permite el service worker de las notificaciones push', () => {
    expect(directiva('worker-src')).toContain("'self'");
  });

  test('Permissions-Policy deja la cámara habilitada para el escáner QR', () => {
    // Un camera=() por reflejo —la configuración "segura" obvia— rompe QrScannerModal.
    const permissions = valorDeCabecera('Permissions-Policy');
    expect(permissions).toContain('camera=(self)');
    expect(permissions).not.toMatch(/camera=\(\)/);
  });

  test('COOP no aísla los popups de los reportes', () => {
    // 'same-origin' a secas corta la referencia al popup, y el flujo de impresión depende
    // de conservarla para hacer win.document.write() y win.print().
    expect(valorDeCabecera('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups');
  });
});
