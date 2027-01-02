import type { HTMLAttributes, ReactNode } from 'react';

interface PageHeadingProps extends HTMLAttributes<HTMLDivElement> {
  eyebrow: string;
  title: string;
  description?: ReactNode;
}

export function PageHeading({ eyebrow, title, description, className = '', ...props }: PageHeadingProps) {
  return (
    <div className={`min-w-0 ${className}`} {...props}>
      <p className="text-xs font-medium tracking-wide text-text-subtle">{eyebrow}</p>
      <h2 className="mt-1 text-2xl font-semibold text-text [overflow-wrap:anywhere]">{title}</h2>
      {description && <p className="mt-2 text-sm text-text-muted">{description}</p>}
    </div>
  );
}
