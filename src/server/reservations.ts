import { invoke } from './relay';
import { requireStaff, type Session } from './session';

export interface Reservation {
  reference: string;
  state: 'before' | 'after' | 'baseline';
  notification: 'captured' | 'failed' | 'queued';
  savedAt: string;
  capturedAt: string | null;
  event: string;
  date: string;
  guestCount: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  error: string;
  transportError: string;
  messageId: string | null;
  subject: string | null;
}

export function findReservation(session: Session, reference: string) {
  return invoke<Reservation | null>('/reservations/read', { session: requireStaff(session), reference });
}

export async function workspace(session: Session) {
  const recent = await invoke<Reservation[]>('/reservations/list', { session: requireStaff(session) });
  const received = recent.filter(record => record.notification === 'captured');
  const failed = recent.filter(record => record.notification === 'failed');
  const counts = {
    saved: recent.length, captured: received.length, failed: failed.length,
    queued: recent.length - received.length - failed.length,
  };
  const latest = {
    baseline: recent.find(record => record.state === 'baseline') ?? null,
    before: recent.find(record => record.state === 'before') ?? null,
    after: recent.find(record => record.state === 'after') ?? null,
  };
  return { recent, received, failed, counts, latest };
}

export type Workspace = Awaited<ReturnType<typeof workspace>>;
