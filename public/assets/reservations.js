(() => {
  const form = document.querySelector('#booking-form');
  const submit = form.querySelector('[type=submit]');
  const submitLabel = submit.querySelector('[data-submit-label]');
  const date = form.elements.namedItem('date');
  const gathering = form.elements.namedItem('event');
  const groupSize = form.elements.namedItem('guestCount');
  const result = document.querySelector('[data-booking-result]');
  const error = document.querySelector('[data-booking-error]');
  const announcement = document.querySelector('[data-booking-announcement]');
  let invalidField;
  let attempt;

  // The WordPress venue runs on UTC. Refresh when returning to a tab overnight.
  function setEarliestDate() {
    date.min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  }
  setEarliestDate();
  date.addEventListener('focus', setEarliestDate);
  window.addEventListener('pageshow', setEarliestDate);
  document.addEventListener('visibilitychange', setEarliestDate);
  const occasion = new URLSearchParams(window.location.search).get('occasion');
  if (!gathering.value && Array.from(gathering.options).some(option => !option.disabled && option.value === occasion)) {
    gathering.value = occasion;
  }

  function clearError() {
    error.hidden = true;
    invalidField?.removeAttribute('aria-invalid');
    invalidField?.removeAttribute('aria-errormessage');
    invalidField = undefined;
  }

  form.addEventListener('input', clearError);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    setEarliestDate();
    if (!date.reportValidity()) return;
    const details = Object.fromEntries(new FormData(form));
    details.guestCount = Number(details.guestCount);
    const gatheringLabel = gathering.selectedOptions[0].textContent;
    const sizeLabel = groupSize.selectedOptions[0].textContent;
    const body = JSON.stringify(details);

    // A lost response may follow a successful write. Reuse the key for an identical retry.
    if (attempt?.body !== body) attempt = { body, key: crypto.randomUUID() };
    clearError();
    announcement.textContent = 'Sending reservation request.';
    form.setAttribute('aria-busy', 'true');
    submit.disabled = true;
    submitLabel.textContent = 'Sending request…';
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key },
        body,
        signal: AbortSignal.timeout(25000),
      });
      const booking = await response.json().catch(() => null);
      if (!response.ok || !booking?.reference) {
        const field = booking?.data?.field ?? booking?.field;
        invalidField = field ? form.elements.namedItem(field) : null;
        error.textContent = response.status < 500 && booking?.message
          ? booking.message : 'We couldn’t confirm that your request was saved. Please try again.';
        error.hidden = false;
        if (invalidField) {
          invalidField.setAttribute('aria-invalid', 'true');
          invalidField.setAttribute('aria-errormessage', error.id);
          invalidField.focus();
        } else {
          error.focus();
        }
        return;
      }
      result.querySelector('[data-reference]').textContent = booking.reference;
      result.querySelector('[data-request-event]').textContent = gatheringLabel;
      result.querySelector('[data-request-size]').textContent = sizeLabel;
      result.querySelector('[data-request-date]').textContent = new Intl.DateTimeFormat(document.documentElement.lang, {
        dateStyle: 'long', timeZone: 'UTC',
      }).format(new Date(details.date));
      result.hidden = false;
      form.hidden = true;
      result.focus();
      announcement.textContent = 'Request received. Reservation reference ' + booking.reference + '.';
    } catch {
      error.textContent = 'The connection dropped. Check your connection and send the same request again.';
      error.hidden = false;
      error.focus();
    } finally {
      form.removeAttribute('aria-busy');
      if (result.hidden) {
        announcement.textContent = '';
        submit.disabled = false;
        submitLabel.textContent = 'Send reservation request';
      }
    }
  });
})();
