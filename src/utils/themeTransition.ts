/** Fundido opcional del tema; la preferencia de movimiento reducido siempre gana. */
export function runThemeTransition(update: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined'
    || typeof document.startViewTransition !== 'function'
    || typeof window.matchMedia !== 'function'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }

  let applied = false;
  const applyOnce = () => {
    if (applied) return;
    applied = true;
    update();
  };
  try {
    const transition = document.startViewTransition(applyOnce);
    // Una captura omitida (otra transición o pestaña oculta) no debe generar un rechazo sin manejar.
    void transition.ready.catch(() => {});
    void transition.finished.catch(() => {});
  } catch {
    applyOnce();
  }
}
