# Sablefern House migration verification

The [original venue](https://sablefern-venue.vercel.app/) and [migrated venue](https://sablefern-migration.vercel.app/) use the same fictional venue content, photography, public routes, and reservation fields. The original reads published data from WordPress. The migrated version serves prebuilt guest HTML and keeps booking, login and draft reads private. PostgreSQL 17.12 and Mailpit run in a dedicated stack on the existing Coolify host. Vercel's Frankfurt function region was selected after observing that the relay host reaches the Frankfurt edge.

## Functional and release checks

- Repeated import reconciled 64 original bookings, 38 historical captured receipts, and 26 historical delivery failures. Existing references survived. A new hosted booking `SF-0E0A3470C102` matched the test inbox message `<SF-0E0A3470C102@sablefern.example>`.
- The relay verified the same booking reference on concurrent retries, rejected a reused key with changed data, blocked access from another demo session, and recovered a real test email from the durable queue after a controlled test-process outage. The thirteenth reviewer credential attempt in one bucket was rate-limited. The deployed relay requires valid HTTPS and rejects anonymous data requests.
- Chrome compared 40 route and viewport combinations at 320, 390, 768, 1280, and 1440 px. Guest routes matched the original copy and measured layout. Some image rendering and icon antialiasing differed. The dashboard keeps the original layout with a link to the editor and a live receipt view. The editor's compact monogram and staff controls were also checked at eight narrow widths.
- All five hosted Chrome regressions passed. They covered legacy routes and media, 404 handling, a mobile reservation and receipt, session isolation, idempotency, origin validation, keyboard reorder, responsive preview, auto-save, and stale-tab conflict recovery. A 390 px browser session published and restored a private Gathering page version.
- Shared revision 2 changed the public visit title after the immutable candidate passed its checks. Revision 3 restored the original title and published the benchmark results. An anonymous browser could read the case study and received 401 for the private staff API. The same 55 mixed-run bookings and receipts reconciled after the rollback. A PostgreSQL-format backup restored all 64 imported records in a scratch database on the migration stack.
- Astro template checking, TypeScript 7 standalone checking, Oxlint, the Astro build, and Bun’s production audit were run. Astro template checking uses the checker’s supported TypeScript 6 dependency. The production audit returned zero known advisories after updating the dependency graph.

## Mobile measurements

Playwright ran paired Chrome visits for five samples per URL. Both versions used the same Pixel 7 profile, 4× CPU throttle, 120 ms network emulation latency, 1.6 Mbps download, 750 kbps upload, and a disabled local browser cache. The table gives medians. Script transfer counts include the HTTP transfer overhead reported by the browser for script resources.

| Page | WordPress LCP | Astro LCP | WordPress script transfer | Astro script transfer |
| --- | ---: | ---: | ---: | ---: |
| Homepage | 5.90 s | 5.12 s | 4,734 B | 3,445 B |
| The house | 4.60 s | 3.28 s | 4,734 B | 3,445 B |
| Reservations | 3.74 s | 2.95 s | 4,734 B | 4,940 B |

Median time to first byte across the three pages was 329–336 ms for WordPress and 329–351 ms for Astro. The reservation page ships its form script. These figures are synthetic lab measurements under the stated device and network settings.

## Traffic measurements

k6 drove three public HTML routes at 2 requests/s for 15 seconds on both live demos. Each returned 31 successful responses. The HTTP p95 was 1.31 s for the WordPress-backed venue and 0.20 s for Astro. Vercel reported a cache hit for 30 of 31 Astro responses and for none of the WordPress-backed responses. The original and migrated caching configurations are part of the comparison. Separate warm Astro browsing at 20 requests/s returned 300 successful responses, with 300 cache hits and 194 ms p95.

The final Astro-only booking run at 3 requests/s for 18 seconds gave 55 successful responses, 55 distinct saved rows, 55 test receipts, and 2.22 s p95. The first mixed run showed dropped iterations. The repeat used a larger k6 worker pool and ran 10 public reads and 3 bookings per second for 18 seconds. It returned 181 public responses and 55 bookings with zero HTTP errors and zero dropped iterations. Each of the 55 bookings matched one saved row and one test receipt. Public p95 was 133 ms and booking p95 was 2.16 s. The WordPress comparison covers page reads. All booking throughput figures cover the migrated venue.

Raw mobile samples and load summaries are produced under the ignored `.runtime/` folder. No persistent customer mail is part of the procedure.

## Guest design refresh

The refresh keeps the Astro venue and the published content at revision 3. It updates the homepage, guest navigation, venue information pages, reservation form, and footer. The live site and the editor preview use the same Astro components. Guest routes dropped the staff profile script, which the staff area still uses. The earlier load figures above describe the original Astro migration.

The local Chrome pass covered all six guest pages across 320, 390, 768, and 1440 px in both appearances. It checked overflow, headings, the keyboard menu and appearance switch. A second visual pass verified loaded photography, the compact mobile reservation fields and the page anchors. All five existing browser regressions passed locally, including booking receipt capture and private draft publishing. The Vercel candidate smoke checks passed for the homepage, house, reservations, staff sign-in, and migration case study.

All five regressions also passed on the hosted refresh. Deployment `dpl_GAVgbTBDa31brbgP5zYFNgUwaiqH` added the final mobile field spacing, which was checked in Chrome at 376 and 390 px and confirmed on the live stylesheet. The live homepage used revision 3 and the updated layout. The private staff endpoint returned 401 to an anonymous request.

## Hospitality usability pass

Used the installed Impeccable polish and craft guidance, consulted the published UI/UX Pro Max checklist, and reviewed Heckfield Place's event enquiry and visitor information as flow references. The prior reservation layout passed Impeccable's in-scope alignment check at 1440 × 900. [UI/UX Pro Max checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/src/ui-ux-pro-max/templates/base/skill-content.md) · [Heckfield Place event enquiry](https://www.heckfieldplace.com/events-enquiry/) · [Heckfield Place visitor information](https://www.heckfieldplace.com/visit-us/)

Deployment `dpl_5NUvgycfW7ppCvMFbtmGCRW6Bvoz` gives gatherings a smaller, photo-led introduction and links from each gathering type into the reservation form. The choice carries through while the preferred date and group size remain explicit inputs. The visit page uses native keyboard-operable disclosures. Successful submissions display the selected gathering, date and size alongside the booking reference. The reservation form uses the existing API and test inbox.

Chrome checked all six guest routes at 320, 390, 768, and 1440 px in both appearances, for 48 checks. All five hosted browser tests passed. The focused flow exercised a keyboard-operated answer, a workshop deep link, recovery after a disconnected request, a saved reference, and matching test mail. The Vercel candidate passed checks for gatherings, visit information, reservations, and staff sign-in. The live venue served the new guest flows with content revision 3.

## The Country Weekend

Asmir selected The Country Weekend after reviewing The House Journal and The Evening House. Two Astra agents implemented the full homepage and Gatherings page. The homepage retains the three photographic routes from the approved opening and continues with the house, rooms, dining and visit planning. Gatherings puts retreat, workshop and celebration links above the terrace photo on phones, then explains meals, overnight stays and arrivals. The mobile header reserves space for the booking link, with staff sign-in inside the menu. The guest pages and the staff preview share components and editable content.

Deployment `dpl_J1YiM5e9fq29DQEdG7LKH7bFs1JH` published revision 4 on the existing project. All five hosted Chrome regressions passed, including the mobile reservation and matching receipt, the private publishing flow, and recovery from a stale editor tab. The Astro check, TypeScript tool check, Oxlint and production build passed. Astro reported the existing `returnValue` deprecation hint in the editor. The performance tables above apply to earlier releases.

A hosted Chrome sweep passed 36 combinations across six guest routes and six widths from 320 to 1440 px. It checked headings, horizontal overflow, keyboard navigation, dark mode persistence, and the three occasion links. Full-page captures for desktop and mobile are in `.runtime/country-weekend/`.

## Single venue landing page

Revision 5, deployment `dpl_HUg2hL6zQbZAPopVGEDUGK6Wpz2E`, replaced the opening triptych with one full-width house photo, one headline, and a reservation link. The scroll continues through food, rooms, gatherings, and visit planning. The guest navigation still links to the full pages. There are no design, page, or device switches on the live landing page. Asmir’s open design review tab now points to the live homepage.

Local and hosted Chrome checked the hero width, heading count, image loading, content sections, booking link, overflow, and keyboard menu at seven widths from 320 to 1920 px. The 390 px phone selected the 115 KB responsive exterior image. The full-size asset is 489 KB. The five hosted browser regressions passed, including mobile reservation confirmation and matching test mail, access isolation, and private editor publishing. Astro check, TypeScript tools check, Oxlint, and the production build passed. Desktop and phone captures are in `.runtime/sablefern-landing/`.

Deployment `dpl_EcFpTex8uADdMAqZvX8yzpveeCCq` made the main reservation button larger and added a short arrow movement on hover, keyboard focus, and press. The site still serves revision 5. Chrome verified the motion, visible focus ring, reduced-motion behavior, and form navigation on desktop and at 320 px.

## Staff desk refresh

Deployment `dpl_H8ZmVS6P5wiMKxViHgsnE8PELE5p` kept published content at revision 5 and updated the staff presentation. The public site now labels Staff in the desktop header and shows Staff sign-in in the footer and mobile menu. The desk has a distinct evergreen sidebar, compact requests table, linked email-delivery counts, and a timeline that distinguishes saving a request from receiving its staff email.

Local and hosted Chrome checks passed at 320, 390, 768, 1024, and 1440 px across both themes. The checks covered public staff access, demo sign-in, recent counts against the API, notifications, reservation filters, inbox, receipt details, account, and sign-out. All five hosted regression tests passed, including a new mobile booking with a matching test receipt and private demo isolation. Astro check, Oxlint, and the tool type check passed. The featured demo records retain an example of a failed staff email. Review captures are in `.runtime/staff-redesign/`.

A follow-up standardizes the staff navigation gaps at 5 px. The demo browser verified the gap and zero extra link margins at 320, 390, 768, 1024, and 1440 px.
