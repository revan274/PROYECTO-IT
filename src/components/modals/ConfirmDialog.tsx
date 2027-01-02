import { useId } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import { ModalDialog } from '../ui/ModalDialog';
import { ScrollRegion } from '../ui/ScrollRegion';

interface ConfirmDialogProps {
  message: ReactNode;
  title?: string;
  confirmLabel?: string;
  className?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  message,
  title = 'Confirmar',
  confirmLabel = 'Confirmar',
  className,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();

  return (
    <ModalDialog
      open
      onClose={onCancel}
      overlayClassName="z-[100]"
      className={`bg-surface w-full max-w-sm rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden flex flex-col ${className || ''}`}
      aria-labelledby={titleId}
      aria-describedby={messageId}
    >
      <h2 id={titleId} className="shrink-0 p-4 sm:p-6 border-b border-border font-semibold text-sm text-text">
        {title}
      </h2>
      <ScrollRegion
        id={messageId}
        aria-label="Mensaje de confirmación"
        className="min-h-0 overflow-y-auto p-4 sm:p-6 text-text-muted text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {message}
      </ScrollRegion>
      <div className="shrink-0 px-4 pb-4 sm:px-6 sm:pb-6 flex flex-wrap gap-3 justify-end">
        <Button data-autofocus variant="secondary" size="md" onClick={onCancel}>
          Cancelar
        </Button>
        <Button variant="danger" size="md" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}
