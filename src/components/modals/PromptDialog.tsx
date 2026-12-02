import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ModalDialog } from '../ui/ModalDialog';

interface PromptDialogProps {
  message: string;
  title?: string;
  defaultValue?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

export function PromptDialog({
  message,
  title = 'Ingresar',
  defaultValue = '',
  onConfirm,
  onCancel,
}: PromptDialogProps) {
  const [value, setValue] = useState(defaultValue);
  const titleId = useId();
  const messageId = useId();

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onConfirm(value);
  };

  return (
    <ModalDialog
      open
      onClose={onCancel}
      overlayClassName="z-[100]"
      className="bg-surface w-full max-w-sm rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden"
      aria-labelledby={titleId}
      aria-describedby={messageId}
    >
      <div id={titleId} className="p-6 border-b border-border font-semibold text-sm text-text">
        {title}
      </div>
      <form onSubmit={handleSubmit}>
        <div className="p-6 flex flex-col gap-4">
          <p id={messageId} className="text-text-muted text-sm leading-relaxed">{message}</p>
          <Input
            aria-label={title}
            data-autofocus
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full"
            placeholder="Opcional"
          />
        </div>
        <div className="px-8 pb-8 flex gap-3 justify-end">
          <Button variant="secondary" size="md" onClick={onCancel}>
            Cancelar
          </Button>
          <Button variant="primary" size="md" type="submit">
            Aceptar
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
