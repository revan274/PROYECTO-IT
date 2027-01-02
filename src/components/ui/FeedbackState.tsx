import type { HTMLAttributes, ReactNode } from 'react';
import { LoaderCircle, TriangleAlert } from 'lucide-react';

interface FeedbackStateProps extends HTMLAttributes<HTMLDivElement> {
  kind: 'loading' | 'error';
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Respuesta asíncrona compartida; las peticiones y los reintentos pertenecen al consumidor. */
export function FeedbackState({ kind, title, description, action, className = '', ...props }: FeedbackStateProps) {
  const Icon = kind === 'loading' ? LoaderCircle : TriangleAlert;
  return (
    <div
      className={`rounded-control border border-border bg-surface-sunken p-4 text-text sm:p-6 ${className}`}
      {...props}
    >
      <div role={kind === 'error' ? 'alert' : 'status'} aria-atomic="true" className="flex items-start gap-3">
        <Icon
          size={20}
          aria-hidden="true"
          className={`mt-0.5 shrink-0 ${kind === 'loading' ? 'animate-spin text-text-subtle motion-reduce:animate-none' : 'text-critical'}`}
        />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="text-sm font-semibold">{title}</p>
          {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
        </div>
      </div>
      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
