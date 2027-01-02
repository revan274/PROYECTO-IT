interface ModalLayer {
  dialog: HTMLElement;
  overlay: HTMLElement;
  opener: HTMLElement | null;
}

const layers: ModalLayer[] = [];
const inertBefore = new Map<HTMLElement, boolean>();
const listeners = new Set<() => void>();
let bodyOverflow = '';

export const subscribeModalFocus = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getActiveDialog = () => layers.at(-1)?.dialog ?? null;

function visible(element: HTMLElement): boolean {
  if (!element.isConnected || element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  for (let current: HTMLElement | null = element; current; current = current.parentElement) {
    const style = getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (current instanceof HTMLDetailsElement && !current.open && !current.querySelector('summary')?.contains(element))
      return false;
  }
  return true;
}

function focusable(dialog: HTMLElement): HTMLElement[] {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]',
    ),
  ).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && visible(element));
}

function focusInside(dialog: HTMLElement) {
  const preferred = dialog.querySelector<HTMLElement>('[autofocus], [data-autofocus]');
  (preferred && visible(preferred) && !preferred.matches(':disabled')
    ? preferred
    : focusable(dialog)[0] || dialog
  ).focus();
}

function isolateTopLayer() {
  for (const [element, wasInert] of inertBefore) element.toggleAttribute('inert', wasInert);
  inertBefore.clear();
  const top = layers.at(-1);
  if (top) {
    for (const sibling of Array.from(document.body.children)) {
      if (!(sibling instanceof HTMLElement) || sibling === top.overlay) continue;
      inertBefore.set(sibling, sibling.hasAttribute('inert'));
      sibling.setAttribute('inert', '');
    }
  }
  listeners.forEach((listener) => listener());
}

/** Stack shared by every modal, including the mobile navigation drawer. */
export function activateModal(dialog: HTMLElement, overlay: HTMLElement, onEscape: () => void) {
  const layer = {
    dialog,
    overlay,
    opener: document.activeElement instanceof HTMLElement ? document.activeElement : null,
  };
  if (!layers.length) {
    bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  layers.push(layer);
  overlay.style.zIndex = String(100 + layers.length * 10);
  isolateTopLayer();
  focusInside(dialog);
  const handleKey = (event: KeyboardEvent) => {
    if (layers.at(-1) !== layer || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = focusable(dialog);
    if (!controls.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const index = controls.indexOf(document.activeElement as HTMLElement);
    if (index < 0 || (!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index === 0)) {
      event.preventDefault();
      (event.shiftKey ? controls[controls.length - 1] : controls[0]).focus();
    }
  };
  const handleFocus = (event: FocusEvent) => {
    if (layers.at(-1) === layer && !dialog.contains(event.target as Node)) focusInside(dialog);
  };
  document.addEventListener('keydown', handleKey);
  document.addEventListener('focusin', handleFocus);
  return () => {
    document.removeEventListener('keydown', handleKey);
    document.removeEventListener('focusin', handleFocus);
    const wasTop = layers.at(-1) === layer;
    const index = layers.indexOf(layer);
    if (index >= 0) layers.splice(index, 1);
    isolateTopLayer();
    if (!layers.length) document.body.style.overflow = bodyOverflow;
    if (!wasTop) return;
    const top = getActiveDialog();
    if (
      layer.opener &&
      layer.opener !== document.body &&
      layer.opener !== document.documentElement &&
      visible(layer.opener) &&
      !layer.opener.matches(':disabled') &&
      (!top || top.contains(layer.opener))
    ) {
      layer.opener.focus();
    } else if (top) focusInside(top);
    else document.getElementById('main-content')?.focus();
  };
}
