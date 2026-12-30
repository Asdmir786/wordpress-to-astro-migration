(() => {
  const form = document.querySelector('#booking-form');
  const plan = document.querySelector('.request-plan');
  const scene = document.querySelector('.request-scene');
  const cover = scene.querySelector('img');
  const photos = { retreat: 'house-exterior', celebration: 'house-table' };
  const picture = new Image();
  picture.dataset.scenePhoto = '';
  const occasion = form.elements.namedItem('event');
  const date = form.elements.namedItem('date');
  const size = form.elements.namedItem('guestCount');
  const calendar = new Intl.DateTimeFormat(document.documentElement.lang, {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });

  function show(part, text) {
    const field = plan.querySelector('[data-plan-' + part + ']');
    if (field.textContent !== text) field.textContent = text;
    field.parentElement.hidden = !text;
  }

  function updatePlan() {
    show('event', occasion.value ? occasion.selectedOptions[0].textContent : '');
    show('date', date.valueAsDate && date.validity.valid ? calendar.format(date.valueAsDate) : '');
    show('size', size.value ? size.selectedOptions[0].textContent : '');
    plan.hidden = !plan.querySelector(':scope > span:not([hidden])');
  }

  async function changeScene() {
    if (!cover || !scene.dataset.retreat) return;
    const event = occasion.value;
    const photo = photos[event];
    cover.removeAttribute('aria-hidden');
    picture.alt = '';
    picture.classList.remove('active');
    if (!photo) return;
    picture.src = '/assets/' + photo + (window.innerWidth < 600 ? '-840' : '-1200') + '.webp';
    try {
      await picture.decode();
      if (occasion.value !== event) return;
      picture.alt = scene.dataset[event];
      cover.setAttribute('aria-hidden', 'true');
      cover.after(picture);
      requestAnimationFrame(() => {
        if (occasion.value === event) picture.classList.add('active');
      });
    } catch { /* Leave the terrace visible if loading fails or the selection changes. */ }
  }

  for (const field of [occasion, date, size]) field.addEventListener('input', updatePlan);
  occasion.addEventListener('change', changeScene);
  window.addEventListener('pageshow', updatePlan);
  updatePlan();
  changeScene();
})();
