import type { Workspace, Reservation } from '../server/reservations';

export const titles = {
  overview: 'Overview',
  reservations: 'Reservations',
  reservation: 'Reservation',
  inbox: 'Inbox',
  account: 'Account settings',
};

export type StaffView = keyof typeof titles;
export type DeskData = Workspace;
export type Booking = Reservation;

export function requestedView(query: URLSearchParams): StaffView {
  const view = query.get('view');
  return view && Object.hasOwn(titles, view) ? view as StaffView : 'overview';
}

export function reservationLink(reference: string) {
  return '/staff/?view=reservation&ref=' + encodeURIComponent(reference);
}

const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
});
const timestamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

export function bookingDate(value?: string | null) {
  return value ? day.format(new Date(value)) : 'Unavailable';
}

export function bookingTime(value?: string | null) {
  return value ? timestamp.format(new Date(value)) + ' UTC' : 'Unavailable';
}

export function deliveryLabel(state: string) {
  switch (state) {
    case 'captured': return 'Received';
    case 'failed': return 'Failed';
    case 'queued': return 'Queued';
    default: return 'Unconfirmed';
  }
}
