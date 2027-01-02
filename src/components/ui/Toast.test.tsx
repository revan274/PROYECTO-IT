import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Toast } from './Toast';
import { ModalDialog } from './ModalDialog';
import { Button } from './Button';

afterEach(() => vi.useRealTimers());

test.each(['error', 'warning'] as const)('%s permanece hasta cerrarlo y cabe dentro del modal activo', (type) => {
  vi.useFakeTimers();
  const close = vi.fn();
  render(
    <>
      <ModalDialog open aria-label="Formulario" onClose={vi.fn()}>
        <Button>Campo</Button>
      </ModalDialog>
      <Toast message="No se pudo guardar. Inténtalo otra vez." type={type} onClose={close} />
    </>,
  );
  const alert = screen.getByRole('alert');
  expect(screen.getByRole('dialog').contains(alert)).toBe(true);
  act(() => vi.advanceTimersByTime(30_000));
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar notificación' }));
  expect(close).toHaveBeenCalledOnce();
});

test('el éxito pausa el cierre automático mientras el usuario lo recorre con teclado', () => {
  vi.useFakeTimers();
  const close = vi.fn();
  render(<Toast message="Guardado" type="success" onClose={close} />);
  const button = screen.getByRole('button', { name: 'Cerrar notificación' });
  fireEvent.focus(button);
  act(() => vi.advanceTimersByTime(10_000));
  expect(close).not.toHaveBeenCalled();
  fireEvent.blur(button);
  act(() => vi.advanceTimersByTime(5000));
  expect(close).toHaveBeenCalledOnce();
});
