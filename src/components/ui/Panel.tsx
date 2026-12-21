import type { ComponentProps } from 'react';
import { panelSkin } from './panelSkin';
import type { PanelVariant } from './panelSkin';

export type PanelProps = ComponentProps<'section'> & { variant?: PanelVariant };

/** Superficie compartida; el espaciado y la distribución pertenecen al consumidor. */
export function Panel({ variant = 'solid', className = '', ...props }: PanelProps) {
  return <section className={`${panelSkin[variant]} ${className}`} {...props} />;
}
