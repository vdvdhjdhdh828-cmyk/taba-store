(() => {
  const key = 'taba-store-intro-seen';
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    // The intro remains available when browser storage is blocked.
  }

  const root = document.documentElement;
  root.classList.add('show-store-intro');

  document.addEventListener('DOMContentLoaded', () => {
    const intro = document.getElementById('store-intro');
    const dismiss = () => root.classList.remove('show-store-intro');
    intro.addEventListener('animationend', (event) => {
      if (event.target === intro) dismiss();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) dismiss();
    });
  }, { once: true });
})();
