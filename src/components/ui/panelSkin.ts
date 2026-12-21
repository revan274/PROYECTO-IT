/** Pieles de superficie; la etiqueta HTML y el layout pertenecen al consumidor. */
export type PanelVariant = 'solid' | 'glass';

const BASE = 'rounded-(--radius-card) border';

export const panelSkin: Record<PanelVariant, string> = {
  solid: `${BASE} border-border bg-surface shadow-(--shadow-card)`,
  glass: `${BASE} border-glass-rim bg-glass shadow-(--shadow-glass)`,
};
