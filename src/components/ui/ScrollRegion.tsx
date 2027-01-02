import type { HTMLAttributes } from 'react';

type ScrollRegionProps = HTMLAttributes<HTMLDivElement> & { 'aria-label': string };

/** Región de tabla que admite desplazamiento horizontal con teclado. */
export function ScrollRegion({ className = '', ...props }: ScrollRegionProps) {
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- La región desplazable requiere foco para las teclas de dirección.
    <div role="region" tabIndex={0} className={`relative max-w-full overflow-x-auto ${className}`} {...props} />
  );
}
