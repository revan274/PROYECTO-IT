import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { HTMLAttributes, ReactNode } from 'react';
import { activateModal } from './modalFocus';

export interface ModalDialogProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  isBusy?: boolean;
  closeOnBackdrop?: boolean;
  overlayClassName?: string;
}

export function ModalDialog({
  open,
  onClose,
  children,
  isBusy = false,
  closeOnBackdrop = true,
  overlayClassName,
  className,
  ...rest
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const isBusyRef = useRef(isBusy);
  useEffect(() => {
    onCloseRef.current = onClose;
    isBusyRef.current = isBusy;
  }, [onClose, isBusy]);
  useEffect(() => {
    if (!open || !dialogRef.current || !overlayRef.current) return;
    return activateModal(dialogRef.current, overlayRef.current, () => {
      if (!isBusyRef.current) onCloseRef.current();
    });
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div
      ref={overlayRef}
      className={[
        'fixed inset-0 bg-scrim/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6',
        overlayClassName,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {closeOnBackdrop && !isBusy && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Cerrar diálogo al seleccionar el fondo"
          className="absolute inset-0 cursor-default bg-transparent"
          onClick={() => onCloseRef.current()}
        />
      )}
      <div
        {...rest}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={['relative z-10 max-h-[calc(100dvh-2rem)] min-w-0', className].filter(Boolean).join(' ')}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
