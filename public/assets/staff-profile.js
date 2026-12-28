(() => {
  const profileKey = 'sablefern-staff-profile';
  const defaults = { displayName: 'Nadia Hale', role: 'Reservations manager', email: 'nadia.hale@example.test' };
  const form = document.querySelector('[data-profile-form]');
  const accountMenu = document.querySelector('[data-account-menu]');
  const shell = document.querySelector('[data-desk-shell]');

  function profileFromStorage() {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(profileKey) || '{}');
    } catch { /* The default profile still works without browser storage. */ }
    return Object.fromEntries(Object.entries(defaults).map(([field, fallback]) => [
      field, typeof saved?.[field] === 'string' && saved[field].trim() ? saved[field].trim().slice(0, field === 'email' ? 120 : 60) : fallback,
    ]));
  }

  function renderProfile(profile) {
    const names = profile.displayName.split(/\s+/);
    const initials = names.slice(0, 2).map((name) => Array.from(name)[0]).join('').toLocaleUpperCase();
    const values = {
      '[data-profile-name]': profile.displayName,
      '[data-profile-short-name]': names[0],
      '[data-profile-initials]': initials,
      '[data-profile-role]': profile.role,
    };
    for (const [selector, value] of Object.entries(values)) {
      for (const element of document.querySelectorAll(selector)) element.textContent = value;
    }
    document.querySelector('[data-profile-staff-link]')?.setAttribute('aria-label', 'Staff dashboard, ' + profile.displayName);

    if (form) {
      for (const [field, value] of Object.entries(profile)) form.elements.namedItem(field).value = value;
    }
  }

  renderProfile(profileFromStorage());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) renderProfile(profileFromStorage());
  });

  if (form) {
    const feedback = document.getElementById('profile-feedback');
    form.querySelector('[data-profile-fields]').disabled = false;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const profile = Object.fromEntries([...new FormData(form)].map(([field, value]) => [field, value.trim()]));
      const field = Object.keys(defaults).find((name) => !profile[name]);
      if (field) {
        feedback.textContent = 'Complete this field to save your changes.';
        form.elements.namedItem(field).focus();
        return;
      }

      let saved = true;
      try {
        sessionStorage.setItem(profileKey, JSON.stringify(profile));
      } catch {
        saved = false;
      }
      renderProfile(profile);
      feedback.textContent = saved ? 'Changes saved.' : 'Changes apply until you leave this page.';
    });
  }

  if (accountMenu) {
    const trigger = accountMenu.querySelector('summary');
    const signOut = accountMenu.querySelector('[data-profile-sign-out]');
    signOut?.form?.addEventListener('submit', () => {
      try { sessionStorage.removeItem(profileKey); } catch { /* Storage is optional. */ }
    });
    accountMenu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && accountMenu.open) {
        event.stopPropagation();
        accountMenu.open = false;
        trigger.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (accountMenu.open && !accountMenu.contains(event.target)) accountMenu.open = false;
    });
  }

  if (shell) {
    const menu = shell.querySelector('[data-desk-menu]');
    const sidebar = document.getElementById(menu.getAttribute('aria-controls'));
    shell.classList.add('desk-menu-enhanced');
    menu.hidden = false;
    const show = (open) => {
      sidebar.dataset.open = String(open);
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'Close staff menu' : 'Open staff menu');
    };
    show(false);

    menu.addEventListener('click', () => {
      const open = sidebar.dataset.open !== 'true';
      show(open);
      if (open) (sidebar.querySelector('[aria-current="page"]') || sidebar.querySelector('nav a')).focus();
    });
    shell.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sidebar.dataset.open === 'true'
          && (sidebar.contains(event.target) || menu.contains(event.target))) {
        show(false);
        menu.focus();
      }
    });
  }
})();
