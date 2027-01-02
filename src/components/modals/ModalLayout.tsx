import React, { useId } from 'react';
import { X } from 'lucide-react';
import { Button } from '../ui/Button';
import { ModalDialog } from '../ui/ModalDialog';

interface ModalLayoutProps {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  isBusy?: boolean;
  widthClassName?: string;
  closeButtonClassName?: string;
  children: React.ReactNode;
}

export function ModalLayout({
  isOpen,
  title,
  onClose,
  isBusy = false,
  widthClassName = 'max-w-lg',
  closeButtonClassName,
  children,
}: ModalLayoutProps) {
  const titleId = useId();

  return (
    <ModalDialog
      open={isOpen}
      onClose={onClose}
      isBusy={isBusy}
      aria-labelledby={titleId}
      className={`bg-surface w-full ${widthClassName} rounded-(--radius-card) border border-border shadow-(--shadow-raised) overflow-hidden flex flex-col [&>form]:min-h-0`}
    >
      <div className="shrink-0 gap-3 p-4 sm:p-6 border-b border-border flex justify-between items-center bg-surface-sunken font-semibold text-base text-text">
        <h2 id={titleId} className="min-w-0 [overflow-wrap:anywhere]">
          {title}
        </h2>
        <Button
          variant="close"
          size="bare"
          onClick={onClose}
          disabled={isBusy}
          aria-label={`Cerrar ${title}`}
          className={`shrink-0 ${closeButtonClassName || ''}`}
        >
          <X size={24} aria-hidden="true" />
        </Button>
      </div>
      {children}
    </ModalDialog>
  );
}

export default ModalLayout;
