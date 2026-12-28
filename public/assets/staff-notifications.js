const notifications = document.querySelector('[data-staff-notifications]');
const toggle = notifications.querySelector('[data-notifications-toggle]');
const tray = document.getElementById(toggle.getAttribute('aria-controls'));
const count = notifications.querySelector('[data-notifications-count]');
const countLabel = notifications.querySelector('[data-notifications-count-label]');
const live = notifications.querySelector('[data-notifications-announcement]');
const message = notifications.querySelector('[data-notifications-message]');
const notificationContent = notifications.querySelector('[data-notification-content]');
const inbox = notifications.querySelector('[data-notifications-received]');
const inboxEmpty = notifications.querySelector('[data-notifications-empty]');
const failures = notifications.querySelector('[data-notifications-failed]');
const failureSummary = notifications.querySelector('[data-notification-failure-summary]');
const failureCount = notifications.querySelector('[data-notification-failure-count]');
const markAll = notifications.querySelector('[data-mark-all]');
const retry = notifications.querySelector('[data-notification-retry]');
const readKey = 'sablefern-staff-notifications-read';
const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

function loadRead() {
  try {
    const saved = JSON.parse(localStorage.getItem(readKey) || '[]');
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

let read = loadRead();
let feed = null;
let refreshing = false;

function saveRead() {
  try {
    localStorage.setItem(readKey, JSON.stringify([...read].slice(-120)));
  } catch { /* Read state remains available while the page stays open. */ }
}

function formattedTime(timestamp) {
  const date = new Date(timestamp);
  return Number.isFinite(date.getTime()) ? timeFormat.format(date) + ' UTC' : '';
}

function inboxRow(item) {
  const li = document.createElement('li');
  const row = document.createElement('a');
  row.href = '/staff/?view=reservation&ref=' + encodeURIComponent(item.reference) + '#record-delivery';
  row.className = 'notification-row';
  row.dataset.reference = item.reference;
  const unread = !read.has(item.reference);
  row.dataset.unread = String(unread);
  const title = document.createElement('strong');
  title.textContent = item.subject;
  const metadata = document.createElement('span');
  metadata.textContent = [item.event, formattedTime(item.capturedAt), unread ? 'Unread' : 'Read'].filter(Boolean).join(' · ');
  row.append(title, metadata);
  li.append(row);
  return li;
}

function issueRow(item) {
  const li = document.createElement('li');
  li.className = 'notification-issue';
  const reference = document.createElement('strong');
  reference.textContent = item.reference;
  const error = document.createElement('span');
  error.textContent = [item.error, formattedTime(item.savedAt)].filter(Boolean).join(' · ');
  li.append(reference, error);
  return li;
}

function renderNotifications() {
  if (!feed) return;
  const active = inbox.contains(document.activeElement) ? document.activeElement.dataset.reference : null;
  let activeReplacement;
  const rows = feed.received.map((item) => {
    const row = inboxRow(item);
    if (item.reference === active) activeReplacement = row.firstElementChild;
    return row;
  });
  inbox.replaceChildren(...rows);
  activeReplacement?.focus({ preventScroll: true });
  failures.replaceChildren(...feed.failed.map(issueRow));
  inboxEmpty.hidden = rows.length > 0;
  failureSummary.textContent = feed.failed.length
    ? 'These requests are on file. Their staff emails failed.'
    : 'No recent email delivery failures.';
  failureCount.textContent = feed.failed.length ? String(feed.failed.length) : '';
  const unread = feed.received.filter((item) => !read.has(item.reference)).length;
  count.textContent = String(unread);
  count.hidden = unread === 0;
  countLabel.textContent = unread ? ' (' + unread + ' unread)' : '';
  markAll.disabled = unread === 0;
}

async function refreshNotifications() {
  if (refreshing) return;
  refreshing = true;
  try {
    const response = await fetch(notifications.dataset.endpoint, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('Notification request failed');
    const next = await response.json();
    if (!Array.isArray(next.received) || !Array.isArray(next.failed)) throw new Error('Unexpected notification response');
    if (JSON.stringify(feed) !== JSON.stringify(next)) {
      const previous = new Set(feed?.received.map((item) => item.reference));
      const added = feed ? next.received.filter((item) => !previous.has(item.reference)).length : 0;
      feed = next;
      renderNotifications();
      if (added) live.textContent = added === 1 ? 'One new reservation email received.' : added + ' new reservation emails received.';
    }
    notificationContent.hidden = false;
    message.hidden = true;
    retry.hidden = true;
  } catch {
    message.textContent = feed ? 'Couldn’t refresh notifications. Showing the last available results.' : 'Couldn’t load staff notifications.';
    message.hidden = false;
    retry.hidden = false;
  } finally {
    refreshing = false;
  }
}

function showTray(open) {
  tray.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) refreshNotifications();
}

toggle.addEventListener('click', () => showTray(tray.hidden));
retry.addEventListener('click', refreshNotifications);
const viewButtons = notifications.querySelectorAll('[data-notification-choice]');
const views = notifications.querySelectorAll('[data-notification-view]');
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    for (const choice of viewButtons) choice.setAttribute('aria-pressed', String(choice === button));
    for (const view of views) view.hidden = view.dataset.notificationView !== button.dataset.notificationChoice;
    notifications.querySelector('.notification-scroll').scrollTop = 0;
  });
}
notifications.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !tray.hidden) {
    showTray(false);
    toggle.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!tray.hidden && !notifications.contains(event.target)) showTray(false);
});

inbox.addEventListener('click', (event) => {
  const row = event.target.closest('a[data-reference]');
  if (!row || read.has(row.dataset.reference)) return;
  read.add(row.dataset.reference);
  saveRead();
});

for (const link of document.querySelectorAll('[data-staff-read]')) {
  link.addEventListener('click', () => {
    read.add(link.dataset.staffRead);
    saveRead();
  });
}

markAll.addEventListener('click', () => {
  for (const item of feed.received) read.add(item.reference);
  saveRead();
  toggle.focus();
  renderNotifications();
});

window.addEventListener('storage', (event) => {
  if (event.key === readKey) {
    read = loadRead();
    renderNotifications();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshNotifications();
});
window.setInterval(() => {
  if (!document.hidden) refreshNotifications();
}, 12000);
refreshNotifications();
