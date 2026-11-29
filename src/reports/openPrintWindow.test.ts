import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Mock } from 'vitest';

import type { ToastType } from '../types/app';

import { openAutoPrintLabelWindow, openHtmlReportWindow } from './openPrintWindow';
import type { ReportWindowMessages } from './openPrintWindow';

// Pruebas de caracterización de openPrintWindow, el pegamento de los reportes imprimibles.
// Se fijan los contratos que un refactor (por ejemplo volver perezosos los builders con
// await import()) podría romper sin que nadie lo note en desarrollo:
//  - window.open se invoca de forma SÍNCRONA dentro del mismo turno que la llamada: si un
//    await se cuela antes, el navegador pierde la "user activation" y bloquea el popup
//    (sobre todo Safari). localhost permite popups, así que el fallo solo aparece en producción.
//  - si el popup se bloquea, el usuario aún recibe el reporte por el enlace de respaldo.
// Se mockea window.open con una ventana falsa y HTML sintético: no se usan reportes reales.

const MENSAJES: ReportWindowMessages = {
  popupFallback: 'Popup bloqueado: se abrió por enlace',
  openError: 'No se pudo abrir el reporte',
  openErrorLevel: 'error',
  renderError: 'No se pudo renderizar el reporte',
};

const HTML = '<html><body><h1>Reporte sintético</h1></body></html>';

interface VentanaFalsa {
  closed: boolean;
  document: {
    readyState: string;
    open: ReturnType<typeof vi.fn>;
    write: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  };
  focus: ReturnType<typeof vi.fn>;
  print: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  onload: (() => void) | null;
}

function crearVentana(readyState = 'complete'): VentanaFalsa {
  return {
    closed: false,
    document: { readyState, open: vi.fn(), write: vi.fn(), close: vi.fn() },
    focus: vi.fn(),
    print: vi.fn(),
    close: vi.fn(),
    addEventListener: vi.fn(),
    onload: null,
  };
}

let abrir: ReturnType<typeof vi.fn>;
let notify: Mock<(mensaje: string, tipo?: ToastType) => void>;
let crearUrl: ReturnType<typeof vi.fn>;
let revocarUrl: ReturnType<typeof vi.fn>;
let enlacesClicados: HTMLAnchorElement[];

function conVentana(ventana: VentanaFalsa | null) {
  abrir.mockReturnValue(ventana);
}

function opciones(autoPrint?: boolean) {
  return { autoPrint, notify, messages: MENSAJES };
}

beforeEach(() => {
  vi.useFakeTimers();
  abrir = vi.fn();
  notify = vi.fn<(mensaje: string, tipo?: ToastType) => void>();
  crearUrl = vi.fn(() => 'blob:fallback-1');
  revocarUrl = vi.fn();
  enlacesClicados = [];
  vi.stubGlobal('open', abrir);
  // jsdom no implementa createObjectURL/revokeObjectURL.
  Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: revocarUrl });
  // El clic real del enlace intentaría navegar; se captura el elemento para inspeccionarlo.
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    enlacesClicados.push(this);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('openHtmlReportWindow: ventana concedida', () => {
  test('abre la ventana de forma síncrona, sin esperar ningún turno asíncrono', () => {
    conVentana(crearVentana());

    openHtmlReportWindow(HTML, opciones());

    // Si un refactor mete un await antes de window.open, esta aserción falla: el popup
    // dejaría de ocurrir dentro del gesto del usuario y Safari lo bloquearía.
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith('', '_blank', 'width=1200,height=900');
  });

  test('escribe el HTML completo en el documento de la ventana y lo cierra', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones());

    // Es el contenido que el usuario verá: debe llegar íntegro y el documento debe cerrarse
    // para que el navegador termine de cargar (y dispare "load").
    expect(ventana.document.write).toHaveBeenCalledWith(HTML);
    expect(ventana.document.close).toHaveBeenCalledTimes(1);
  });

  test('no imprime ni avisa nada cuando autoPrint está desactivado', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones());
    vi.advanceTimersByTime(5000);

    // Abrir para "presentación" no debe lanzar el diálogo de impresión por sorpresa.
    expect(ventana.print).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  test('con autoPrint imprime una sola vez cuando el documento ya está completo', () => {
    const ventana = crearVentana('complete');
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones(true));
    vi.advanceTimersByTime(5000);

    // El evento "load" y el temporizador de respaldo compiten: imprimir dos veces abriría
    // dos diálogos de impresión.
    expect(ventana.focus).toHaveBeenCalledTimes(1);
    expect(ventana.print).toHaveBeenCalledTimes(1);
  });

  test('con autoPrint imprime por el temporizador de respaldo si "load" nunca llega', () => {
    const ventana = crearVentana('complete');
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones(true));
    vi.advanceTimersByTime(1200);

    // Algunos navegadores no disparan "load" tras document.write; el respaldo garantiza
    // que el reporte se imprima igual.
    expect(ventana.print).toHaveBeenCalledTimes(1);
  });

  test('con autoPrint imprime tras el evento "load" sin esperar al respaldo', () => {
    const ventana = crearVentana('complete');
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones(true));
    const escuchaLoad = ventana.addEventListener.mock.calls.find(([tipo]) => tipo === 'load');
    expect(escuchaLoad).toBeDefined();
    (escuchaLoad?.[1] as () => void)();
    vi.advanceTimersByTime(300);

    // Camino rápido: el reporte sale poco después de cargar, bastante antes de 1200 ms.
    expect(ventana.print).toHaveBeenCalledTimes(1);
  });

  test('con autoPrint no imprime si el usuario cerró la ventana antes', () => {
    const ventana = crearVentana('complete');
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones(true));
    ventana.closed = true;
    vi.advanceTimersByTime(5000);

    // Imprimir sobre una ventana cerrada lanzaría errores o abriría un diálogo huérfano.
    expect(ventana.print).not.toHaveBeenCalled();
  });

  test('con autoPrint no imprime mientras el documento no esté completo', () => {
    const ventana = crearVentana('loading');
    conVentana(ventana);

    openHtmlReportWindow(HTML, opciones(true));
    vi.advanceTimersByTime(5000);

    // Imprimir un documento a medias produciría un reporte incompleto en papel.
    expect(ventana.print).not.toHaveBeenCalled();
  });
});

describe('openHtmlReportWindow: popup bloqueado', () => {
  beforeEach(() => conVentana(null));

  test('entrega el HTML por un enlace con Blob URL y rel="noopener noreferrer"', () => {
    openHtmlReportWindow(HTML, opciones());

    // Camino que un refactor rompe sin que nadie lo note: si el popup falla, el reporte
    // debe seguir llegando. El rel evita que la página abierta acceda a window.opener.
    expect(crearUrl).toHaveBeenCalledTimes(1);
    const blob = crearUrl.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('text/html;charset=utf-8');
    expect(enlacesClicados).toHaveLength(1);
    const enlace = enlacesClicados[0];
    expect(enlace.getAttribute('href')).toBe('blob:fallback-1');
    expect(enlace.getAttribute('target')).toBe('_blank');
    expect(enlace.getAttribute('rel')).toBe('noopener noreferrer');
  });

  test('el Blob contiene exactamente el HTML del reporte', async () => {
    openHtmlReportWindow(HTML, opciones());

    const blob = crearUrl.mock.calls[0][0] as Blob;
    vi.useRealTimers();
    // Blob.text() no existe en jsdom; FileReader sí.
    const texto = await new Promise<string>((resolver) => {
      const lector = new FileReader();
      lector.onload = () => resolver(String(lector.result));
      lector.readAsText(blob);
    });

    // Lo que el usuario verá en la pestaña de respaldo es exactamente el reporte.
    expect(texto).toBe(HTML);
  });

  test('avisa al usuario con el mensaje de popup bloqueado en nivel warning', () => {
    openHtmlReportWindow(HTML, opciones());

    // Sin este aviso el usuario no sabría por qué el reporte se abrió de otra forma.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(MENSAJES.popupFallback, 'warning');
  });

  test('libera la Blob URL pasados 2 segundos y no antes', () => {
    openHtmlReportWindow(HTML, opciones());

    vi.advanceTimersByTime(1999);
    expect(revocarUrl).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    // Revocar antes dejaría la pestaña sin contenido; no revocar filtraría memoria.
    expect(revocarUrl).toHaveBeenCalledWith('blob:fallback-1');
  });

  test('no reintenta otra ventana ni imprime, aunque autoPrint esté activo', () => {
    openHtmlReportWindow(HTML, opciones(true));
    vi.advanceTimersByTime(5000);

    // Un solo window.open: el fallback no debe reintentar otra ventana, y no hay
    // ventana sobre la que imprimir.
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  test('si el fallback lanza error avisa con openError y el nivel configurado', () => {
    crearUrl.mockImplementation(() => {
      throw new Error('sin createObjectURL');
    });

    expect(() => openHtmlReportWindow(HTML, opciones())).not.toThrow();

    // El click del usuario nunca debe terminar en una excepción sin manejar.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(MENSAJES.openError, MENSAJES.openErrorLevel);
  });

  test('respeta un openErrorLevel distinto cuando falla el fallback', () => {
    crearUrl.mockImplementation(() => {
      throw new Error('fallo');
    });

    openHtmlReportWindow(HTML, {
      notify,
      messages: { ...MENSAJES, openErrorLevel: 'warning' },
    });

    // El nivel lo decide quien llama (cada reporte tiene su política), no el módulo.
    expect(notify).toHaveBeenCalledWith(MENSAJES.openError, 'warning');
  });
});

describe('openHtmlReportWindow: error al renderizar', () => {
  test('si document.write falla cierra la ventana, avisa con renderError y no imprime', () => {
    const ventana = crearVentana();
    ventana.document.write.mockImplementation(() => {
      throw new Error('documento inaccesible');
    });
    conVentana(ventana);

    expect(() => openHtmlReportWindow(HTML, opciones(true))).not.toThrow();
    vi.advanceTimersByTime(5000);

    // No debe quedar una ventana en blanco abierta ni intentarse imprimir.
    expect(ventana.close).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(MENSAJES.renderError, 'error');
    expect(ventana.print).not.toHaveBeenCalled();
  });

  test('si además win.close() falla igual avisa del error de renderizado', () => {
    const ventana = crearVentana();
    ventana.document.write.mockImplementation(() => {
      throw new Error('documento inaccesible');
    });
    ventana.close.mockImplementation(() => {
      throw new Error('ya cerrada');
    });
    conVentana(ventana);

    expect(() => openHtmlReportWindow(HTML, opciones())).not.toThrow();

    // El fallo secundario no debe tapar el aviso al usuario.
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(MENSAJES.renderError, 'error');
  });
});

describe('openAutoPrintLabelWindow: ventana de etiquetas', () => {
  test('abre una ventana pequeña de forma síncrona y devuelve true', () => {
    conVentana(crearVentana());

    const resultado = openAutoPrintLabelWindow(HTML);

    // Mismo riesgo de user activation que el reporte grande: window.open debe ser inmediato.
    expect(resultado).toBe(true);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith('', '_blank', 'width=580,height=420');
  });

  test('devuelve false cuando el popup está bloqueado y no hace fallback', () => {
    conVentana(null);

    const resultado = openAutoPrintLabelWindow(HTML);
    vi.advanceTimersByTime(5000);

    // El llamador usa este false para avisar al usuario; aquí NO hay enlace de respaldo
    // (a diferencia de openHtmlReportWindow).
    expect(resultado).toBe(false);
    expect(crearUrl).not.toHaveBeenCalled();
    expect(enlacesClicados).toHaveLength(0);
  });

  test('escribe el HTML y cierra el documento', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openAutoPrintLabelWindow(HTML);

    expect(ventana.document.write).toHaveBeenCalledWith(HTML);
    expect(ventana.document.close).toHaveBeenCalledTimes(1);
  });

  test('imprime y cierra la ventana a los 450 ms si "onload" no se dispara', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openAutoPrintLabelWindow(HTML);
    vi.advanceTimersByTime(449);
    expect(ventana.print).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    // La etiqueta se imprime y la ventana se cierra sola: el usuario no la gestiona.
    expect(ventana.focus).toHaveBeenCalledTimes(1);
    expect(ventana.print).toHaveBeenCalledTimes(1);
    expect(ventana.close).toHaveBeenCalledTimes(1);
  });

  test('imprime y cierra al dispararse "onload" sin esperar al temporizador', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openAutoPrintLabelWindow(HTML);
    expect(typeof ventana.onload).toBe('function');
    ventana.onload?.();

    expect(ventana.print).toHaveBeenCalledTimes(1);
    expect(ventana.close).toHaveBeenCalledTimes(1);
  });

  test('imprime una sola vez aunque coincidan "onload" y el temporizador', () => {
    const ventana = crearVentana();
    conVentana(ventana);

    openAutoPrintLabelWindow(HTML);
    ventana.onload?.();
    vi.advanceTimersByTime(5000);

    // Doble impresión = dos etiquetas físicas por cada clic.
    expect(ventana.print).toHaveBeenCalledTimes(1);
    expect(ventana.close).toHaveBeenCalledTimes(1);
  });
});
