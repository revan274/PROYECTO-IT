import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { Button } from './Button';
import { ModalDialog } from './ModalDialog';

function DialogHarness({ onClose = () => undefined }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => {
    onClose();
    setOpen(false);
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir diálogo</Button>
      <ModalDialog open={open} onClose={close} aria-labelledby="test-dialog-title" className="bg-white">
        <h2 id="test-dialog-title">Diálogo accesible</h2>
        <Button data-autofocus>Primera acción</Button>
        <Button>Última acción</Button>
      </ModalDialog>
    </>
  );
}

describe('ModalDialog', () => {
  test('expone semántica de diálogo y mantiene el foco dentro', () => {
    render(<DialogHarness />);
    const trigger = screen.getByRole('button', { name: 'Abrir diálogo' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Diálogo accesible' });
    const first = screen.getByRole('button', { name: 'Primera acción' });
    const last = screen.getByRole('button', { name: 'Última acción' });

    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(first);

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  test('cierra con Escape y restaura el foco al control que lo abrió', () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    const trigger = screen.getByRole('button', { name: 'Abrir diálogo' });
    trigger.focus();
    fireEvent.click(trigger);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  test('omite controles ocultos y tabindex negativo, y contiene el foco programático', () => {
    render(
      <>
        <Button>Fondo</Button>
        <ModalDialog open onClose={vi.fn()} aria-label="Visibilidad">
          <Button hidden data-autofocus>
            Oculto
          </Button>
          <div style={{ display: 'none' }}>
            <Button>Ancestro oculto</Button>
          </div>
          <Button tabIndex={-1}>Fuera de Tab</Button>
          <Button>Primero visible</Button>
          <Button>Último visible</Button>
        </ModalDialog>
      </>,
    );
    const first = screen.getByRole('button', { name: 'Primero visible' });
    expect(document.activeElement).toBe(first);
    screen.getByRole('button', { name: 'Último visible' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    screen.getByRole('button', { name: 'Fondo' }).focus();
    expect(document.activeElement).toBe(first);
  });

  test('Escape solo cierra el modal superior y conserva el bloqueo hasta cerrar el padre', () => {
    const parentClose = vi.fn();
    function Nested() {
      const [parent, setParent] = useState(false);
      const [child, setChild] = useState(false);
      return (
        <>
          <Button onClick={() => setParent(true)}>Abrir padre</Button>
          <ModalDialog
            open={parent}
            aria-label="Padre"
            onClose={() => {
              parentClose();
              setParent(false);
            }}
          >
            <Button onClick={() => setChild(true)}>Abrir hijo</Button>
            <ModalDialog open={child} aria-label="Hijo" onClose={() => setChild(false)}>
              <Button>Acción hijo</Button>
            </ModalDialog>
          </ModalDialog>
        </>
      );
    }
    render(<Nested />);
    const opener = screen.getByRole('button', { name: 'Abrir padre' });
    opener.focus();
    fireEvent.click(opener);
    const childOpener = screen.getByRole('button', { name: 'Abrir hijo' });
    childOpener.focus();
    fireEvent.click(childOpener);
    expect(screen.getByRole('dialog', { name: 'Padre' }).parentElement?.hasAttribute('inert')).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Hijo' })).toBeNull();
    expect(parentClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(childOpener);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(parentClose).toHaveBeenCalledOnce();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(document.activeElement).toBe(opener);
  });

  test('respeta busy y recupera el contenedor cuando no hay controles habilitados', () => {
    const close = vi.fn();
    const { rerender } = render(
      <ModalDialog open isBusy onClose={close} aria-label="Guardando">
        <Button disabled>Guardar</Button>
      </ModalDialog>,
    );
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).not.toHaveBeenCalled();
    rerender(
      <ModalDialog open onClose={close} aria-label="Guardando">
        <Button disabled>Guardar</Button>
      </ModalDialog>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });

  test('restaura el inert previo al desmontar', () => {
    const existing = document.createElement('div');
    existing.setAttribute('inert', '');
    document.body.append(existing);
    const { unmount, container } = render(
      <ModalDialog open onClose={vi.fn()} aria-label="Aislado">
        <Button>Dentro</Button>
      </ModalDialog>,
    );
    expect(container.hasAttribute('inert')).toBe(true);
    unmount();
    expect(container.hasAttribute('inert')).toBe(false);
    expect(existing.hasAttribute('inert')).toBe(true);
    existing.remove();
  });

  test('si desaparece el disparador devuelve el foco al contenido principal', () => {
    function RemovedOpener() {
      const [opened, setOpened] = useState(false);
      const [everOpened, setEverOpened] = useState(false);
      return (
        <>
          <main id="main-content" tabIndex={-1}>
            Contenido
          </main>
          {!everOpened && (
            <Button
              onClick={() => {
                setEverOpened(true);
                setOpened(true);
              }}
            >
              Abrir una vez
            </Button>
          )}
          <ModalDialog open={opened} aria-label="Sin disparador" onClose={() => setOpened(false)}>
            <Button>Acción</Button>
          </ModalDialog>
        </>
      );
    }
    render(<RemovedOpener />);
    const opener = screen.getByRole('button', { name: 'Abrir una vez' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});
