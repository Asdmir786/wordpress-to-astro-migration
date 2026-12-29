# Sablefern House · WordPress migration

Sablefern House is a fictional country venue. This project carries the original site’s routes, design, reservations, and staff workflows from a WordPress-backed Vercel site to Astro, React, and PostgreSQL. The staff editor offers Quick Appearance and a focused Theme Builder. Both use the same page templates as the public site when previewing changes.

- [Original venue](https://sablefern-venue.vercel.app/)
- [Migrated venue](https://sablefern-migration.vercel.app/)
- [Staff sign-in](https://sablefern-migration.vercel.app/login/)
- [Migration case study](https://sablefern-migration.vercel.app/migration/)

The house tour retains the WordPress venue’s photographs and reservation links. Its controls work independently of scroll, and reduced motion disables pinning. The editor keeps the original static preview for precise content edits. Replacing the opening photograph with a different subject disables the default house sequence. The comparison page pairs updated screenshots of the two homepages. Benchmark results are historical and predate the design refresh.

Use **Open demo dashboard** to create an isolated workspace. Make a reservation using an address ending in `.test` to see it in the desk and test inbox. The editor can save, preview, and publish a version within that workspace. The reviewer role can queue a shared publication.

## Local setup

Use Bun 1.4.2 and Node 22.23.4 or newer in the Node 22 series. Provision PostgreSQL 17 and a test-only Mailpit instance. Copy the settings in `.env.example` into an ignored file such as `.env`. Generate a session key, use dedicated reviewer credentials, and point mail settings to the isolated catcher.

```sh
bun install --frozen-lockfile
bun run migrate
bun run dev --port 4327
```

The importer is idempotent. It carries forward the fictional bookings and historical delivery receipts in `scripts/migrate-fixture.json`. `scripts/migrate-export.py` records how those fixtures were derived from the WordPress export and test inbox. Public builds use the persisted published revision when configured, with a checked-in sample as the offline build default.

```sh
bun run lint
bun run check
bun run check:tools
bun run build
bun audit --prod
bun scripts/migrate-verify.ts
bunx playwright install chromium
bun run test:e2e
```

Set `TEST_ORIGIN` to the running local or hosted app for Playwright. Set `PLAYWRIGHT_CHANNEL=chrome` if you want to use an existing Chrome installation.

Astro checking uses TypeScript 6 to stay within the Astro checker's supported versions. The standalone migration and publishing scripts are also checked with TypeScript 7.1.2.

## Hosting and shared publication

The Vercel site serves the guest pages and the staff dashboard. `infra/compose.yml` runs an isolated PostgreSQL 17, Mailpit, and data relay stack on the Coolify host. Only the HTTPS relay is routed publicly. It requires a dedicated server credential. The database and mail ports stay on the project network. Store the stack’s settings outside Git. Apply the migration before bringing a new relay online and back up the database using a PostgreSQL 17 client.

Run `bun scripts/publish.ts` from a trusted machine linked to this Vercel project when a shared revision is queued. It requires `RELAY_URL`, `RELAY_TOKEN`, `PUBLIC_SITE_ORIGIN`, `VERCEL_CLI_ENTRY` pointing to the installed Vercel CLI JavaScript entry, and `SABLEFERN_VERCEL_TOKEN`. `VERCEL_AUTOMATION_BYPASS` is optional for protected candidate URLs. The publisher builds the specific queued revision, deploys a candidate without assigning it the live domain, checks pages and revision identity, and then promotes it. The database keeps the previous release available for restoration. Keep one authorized worker per deployment and leave the account token in that runner’s protected environment.

## Performance evidence

`tests/load/mobile.mjs` compares five measurements per page using the same Chrome device profile, simulated network, and CPU throttle. `tests/load/traffic.js` has independent k6 scenarios for browsing and booking. Use the scripts only on owned staging targets. Reconcile booking references and delivery receipts before interpreting throughput. The [migration case study](https://sablefern-migration.vercel.app/migration/) carries measurements and test conditions from the reviewed release.
