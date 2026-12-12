import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { QrScannerModal } from './QrScannerModal';

// El Urovo en modo teclado "escribe" el código y termina con Enter: ese Enter debe
// resolver la lectura, no agregar un salto de línea.

function renderModal(onResolve: () => void, manualInput = 'CPU-00042') {
  render(
    <QrScannerModal
      open
      videoRef={{ current: null }}
      isScannerActive={false}
      isCameraSupported={false}
      scannerStatus="Escanea el QR, el tag o el número de serie."
      manualInput={manualInput}
      isResolving={false}
      onClose={vi.fn()}
      onManualInputChange={vi.fn()}
      onResolve={onResolve}
      onClear={vi.fn()}
    />,
  );
  return screen.getByLabelText('Código escaneado');
}

describe('QrScannerModal — lector en modo teclado', () => {
  test('Enter resuelve la lectura y Shift+Enter no', () => {
    const onResolve = vi.fn();
    const input = renderModal(onResolve);
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(onResolve).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onResolve).toHaveBeenCalledTimes(1);
  });

  test('Enter con el campo vacío no resuelve nada', () => {
    const onResolve = vi.fn();
    const input = renderModal(onResolve, '   ');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onResolve).not.toHaveBeenCalled();
  });
});
