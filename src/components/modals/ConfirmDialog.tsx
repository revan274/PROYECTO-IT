import { useId } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../ui/Button';
import { ModalDialog } from '../ui/ModalDialog';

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
      className={`bg-surface w-full max-w-sm rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden ${className || ''}`}
      aria-labelledby={titleId}
      aria-describedby={messageId}
    >
      <div id={titleId} className="p-6 border-b border-border font-semibold text-sm text-text">
        {title}
      </div>
      <div id={messageId} className="p-6 text-text-muted text-sm leading-relaxed whitespace-pre-wrap">
        {message}
      </div>
      <div className="px-8 pb-8 flex gap-3 justify-end">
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
