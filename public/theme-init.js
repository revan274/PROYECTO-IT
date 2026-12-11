// Aplica el tema antes del primer pintado para evitar el destello claro.
// La clave debe coincidir con THEME_STORAGE_KEY (src/constants/app.ts).
(function () {
  try {
    var stored = localStorage.getItem('mesa_it_theme');
    var isDark = stored === 'dark'
      || (stored !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  } catch {
    /* localStorage puede estar bloqueado: se queda en claro. */
  }
})();
