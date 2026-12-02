import { useEffect } from 'react';
import { AlertTriangle, CheckCircle } from 'lucide-react';

type ToastType = 'success' | 'error' | 'warning';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
}

export function Toast({ message, type, onClose }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bg = type === 'success' ? 'bg-ok' : type === 'error' ? 'bg-critical' : 'bg-warning';

  return (
    <div
      role={type === 'success' ? 'status' : 'alert'}
      aria-live={type === 'success' ? 'polite' : 'assertive'}
      aria-atomic="true"
      className={`fixed bottom-6 right-6 ${bg} text-on-state px-5 py-3 rounded-card shadow-raised flex items-center gap-3 animate-toast-in z-50`}
    >
      {type === 'success'
        ? <CheckCircle size={20} aria-hidden="true" />
        : <AlertTriangle size={20} aria-hidden="true" />}
      <span className="font-semibold text-sm">{message}</span>
    </div>
  );
}
