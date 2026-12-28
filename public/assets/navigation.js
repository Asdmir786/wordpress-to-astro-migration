const themeKey = 'sablefern-theme';
const themeToggle = document.querySelector('[data-theme-toggle]');
const menuToggle = document.querySelector('[data-menu-toggle]');
const menu = document.getElementById('venue-navigation');
const colorPreference = window.matchMedia('(prefers-color-scheme: dark)');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let pageTransition;

function animatePage(className, update) {
  const root = document.documentElement;
  if (pageTransition) {
    pageTransition.commit();
    pageTransition.transition.skipTransition();
    root.classList.remove(pageTransition.className);
    pageTransition = undefined;
  }
  if (motionPreference.matches || typeof document.startViewTransition !== 'function') {
    update();
    return;
  }

  let committed = false;
  const commit = () => {
    if (committed) return;
    committed = true;
    update();
  };
  const active = { className, commit };
  pageTransition = active;
  root.classList.add(className);
  try {
    active.transition = document.startViewTransition(() => {
      if (pageTransition === active) commit();
    });
  } catch {
    root.classList.remove(className);
    pageTransition = undefined;
    commit();
    return;
  }

  const release = () => {
    if (pageTransition !== active) return;
    root.classList.remove(className);
    pageTransition = undefined;
  };
  active.transition.ready.catch(() => {});
  active.transition.finished.then(release, release);
}

function savedPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch { /* The current screen stays usable without browser storage. */ }
}

if (menuToggle && menu) {
  menuToggle.hidden = false;
  menu.closest('header').classList.add('menu-enhanced');

  function openMenu(open) {
    menu.dataset.open = String(open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  }

  openMenu(false);
  menuToggle.addEventListener('click', () => {
    const opening = menu.dataset.open !== 'true';
    openMenu(opening);
    if (opening) menu.querySelector('a')?.focus();
  });
  menu.closest('header').addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.dataset.open === 'true') {
      openMenu(false);
      menuToggle.focus();
    }
  });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' mode';
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
}

if (themeToggle) {
  themeToggle.hidden = false;
  applyTheme(document.documentElement.dataset.theme || 'light');
  colorPreference.addEventListener('change', (event) => {
    if (!savedPreference(themeKey)) applyTheme(event.matches ? 'dark' : 'light');
  });

  themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    const bounds = themeToggle.getBoundingClientRect();
    const root = document.documentElement;
    root.style.setProperty('--theme-origin-x', bounds.left + bounds.width / 2 + 'px');
    root.style.setProperty('--theme-origin-y', bounds.top + bounds.height / 2 + 'px');
    animatePage('appearance-changing', () => {
      savePreference(themeKey, next);
      applyTheme(next);
    });
  });
}

window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  if (themeToggle) applyTheme(savedPreference(themeKey) || (colorPreference.matches ? 'dark' : 'light'));
});
