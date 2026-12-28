import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';
import exec from 'k6/execution';

const origin = __ENV.TEST_ORIGIN;
if (!origin || !/^https?:\/\/(?:localhost|127\.0\.0\.1|[a-z\d-]+\.vercel\.app)(?::\d+)?$/i.test(origin)) {
  throw new Error('Set TEST_ORIGIN to an owned staging deployment or local preview origin.');
}
if (__ENV.OWN_STAGING !== 'yes') throw new Error('Confirm this is your staging target with OWN_STAGING=yes.');

const publicRate = Number(__ENV.PUBLIC_RPS ?? 0);
const bookingRate = Number(__ENV.BOOKING_RPS ?? 0);
const seconds = Number(__ENV.DURATION_SECONDS ?? 20);
const run = __ENV.RUN_LABEL;
for (const [value, min, max] of [[publicRate, 0, 100], [bookingRate, 0, 10], [seconds, 5, 120]]) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Invalid load-test limits.');
}
if (publicRate + bookingRate === 0) throw new Error('Choose a public or booking request rate.');
if (bookingRate && !/^[a-z\d-]{1,24}$/.test(run ?? '')) throw new Error('Use a unique alphanumeric RUN_LABEL for booking reconciliation.');

const publicRoutes = ['/', '/the-house/', '/reservations/'];
const saves = new Counter('saved_bookings');
const cdnHits = new Counter('cdn_hits');
const pageRequests = new Counter('page_requests');

function scenario(rate, execName) {
  return {
    executor: 'constant-arrival-rate', exec: execName, rate, timeUnit: '1s', duration: `${seconds}s`,
    preAllocatedVUs: Math.min(rate * 5 + 5, 80), maxVUs: Math.min(rate * 9 + 12, 120), gracefulStop: '10s',
  };
}

export const options = {
  scenarios: {
    ...(publicRate ? { browse: scenario(publicRate, 'browse') } : {}),
    ...(bookingRate ? { book: scenario(bookingRate, 'book') } : {}),
  },
  summaryTrendStats: ['min', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    dropped_iterations: ['count==0'],
    ...(publicRate ? {
      'checks{flow:public}': ['rate>0.99'],
      'http_req_duration{flow:public}': [`p(95)<${Number(__ENV.PUBLIC_P95_MS ?? 800)}`],
    } : {}),
    ...(bookingRate ? {
      'checks{flow:booking}': ['rate>0.99'],
      'http_req_duration{flow:booking}': [`p(95)<${Number(__ENV.BOOKING_P95_MS ?? 2000)}`],
    } : {}),
  },
};

export function browse() {
  const route = publicRoutes[exec.scenario.iterationInTest % publicRoutes.length];
  const result = http.get(`${origin}${route}`, { tags: { flow: 'public', name: 'venue page' } });
  pageRequests.add(1);
  cdnHits.add(result.headers['X-Vercel-Cache'] === 'HIT' ? 1 : 0);
  check(result, { 'venue HTML returned': (response) => response.status === 200 && response.body.includes('Sablefern') }, { flow: 'public' });
}

export function book() {
  const suffix = `${run}-${exec.scenario.iterationInTest}`;
  const preferredDate = new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
  const endpoint = __ENV.LEGACY_BOOKING === 'yes' ? '/wp-json/alder-booking/v1/reservation' : '/api/reservations';
  const result = http.post(`${origin}${endpoint}`, JSON.stringify({
    state: 'after', event: 'retreat', date: preferredDate, guestCount: 12,
    guestName: `Benchmark ${run}`, guestEmail: `${suffix}@example.test`, guestPhone: '+1 202 555 0107',
  }), {
    headers: {
      'Content-Type': 'application/json', 'Idempotency-Key': `benchmark-${suffix}`, Origin: origin,
      ...(__ENV.BOOKING_COOKIE ? { Cookie: __ENV.BOOKING_COOKIE } : {}),
    },
    tags: { flow: 'booking', name: 'save booking' },
  });
  const success = check(result, {
    'booking returned a saved reference': (response) => response.status >= 200 && response.status < 300 && /"reference"\s*:\s*"SF-[A-Z0-9]+"/i.test(response.body),
  }, { flow: 'booking' });
  saves.add(success ? 1 : 0);
}
