import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { controlSkin } from '../ui/controlSkin';

export function RouteFocus() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const timer = window.setTimeout(() => document.getElementById('main-content')?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);
  return (
    <a
      href="#main-content"
      className={`${controlSkin.form} fixed left-4 top-4 z-[200] -translate-y-[200%] font-semibold shadow-raised focus:translate-y-0`}
      onClick={(event) => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}
    >
      Saltar al contenido principal
    </a>
  );
}
