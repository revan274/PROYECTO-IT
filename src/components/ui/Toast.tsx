import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle, X } from 'lucide-react';
import { Button } from './Button';
import { getActiveDialog, subscribeModalFocus } from './modalFocus';

type ToastType = 'success' | 'error' | 'warning';
interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
}

export function Toast({ message, type, onClose }: ToastProps) {
  const activeDialog = useSyncExternalStore(subscribeModalFocus, getActiveDialog, () => null);
  const host = activeDialog || document.getElementById('app-notifications');
  const closeRef = useRef(onClose);
  const priorFocus = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (type !== 'success' || paused) return;
    const timer = setTimeout(() => closeRef.current(), 5000);
    return () => clearTimeout(timer);
  }, [message, type, paused]);
  const bg = type === 'success' ? 'bg-ok' : type === 'error' ? 'bg-critical' : 'bg-warning';
  return createPortal(
    <div
      className={[
        host
          ? 'relative m-4 mb-0 min-w-0 max-w-full max-h-[35dvh] shrink-0 overflow-y-auto last:mb-4'
          : 'fixed bottom-4 right-4 max-w-[calc(100vw-2rem)] sm:bottom-6 sm:right-6 sm:max-w-lg',
        bg,
        'text-on-state px-4 py-3 rounded-card shadow-raised flex items-start gap-3 animate-toast-in z-[200]',
      ].join(' ')}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div role={type === 'success' ? 'status' : 'alert'} aria-atomic="true" className="flex min-w-0 items-start gap-3">
        {type === 'success' ? (
          <CheckCircle size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
        ) : (
          <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
        )}
        <span className="text-sm font-semibold [overflow-wrap:anywhere]">{message}</span>
      </div>
      <Button
        variant="plain"
        size="icon"
        aria-label="Cerrar notificación"
        onClick={(event) => {
          if (event.currentTarget === document.activeElement) {
            const previous = priorFocus.current;
            if (previous?.isConnected && !previous.closest('[inert]') && !previous.matches(':disabled'))
              previous.focus();
            else (activeDialog || document.getElementById('main-content'))?.focus();
          }
          onClose();
        }}
        className="-my-2 shrink-0"
        style={{ outlineColor: 'var(--color-on-state)' }}
      >
        <X size={18} aria-hidden="true" />
      </Button>
    </div>,
    host || document.body,
  );
}
