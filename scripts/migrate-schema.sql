CREATE TABLE IF NOT EXISTS reservations (
  reference text PRIMARY KEY CHECK (reference ~ '^(SF|AH)-[A-F0-9]{12}$'),
  owner text NOT NULL,
  request_key text NOT NULL,
  source_id integer UNIQUE,
  featured boolean NOT NULL DEFAULT false,
  state text NOT NULL CHECK (state IN ('baseline', 'before', 'after')),
  saved_at timestamptz NOT NULL DEFAULT now(),
  event text NOT NULL CHECK (event IN ('retreat', 'celebration', 'workshop')),
  visit_date date NOT NULL,
  guest_count smallint NOT NULL CHECK (guest_count IN (12, 24, 48)),
  guest_name text NOT NULL,
  guest_email text NOT NULL,
  guest_phone text NOT NULL,
  UNIQUE (owner, request_key),
  CHECK ((owner = 'import') = (source_id IS NOT NULL)),
  CHECK (NOT featured OR owner = 'import')
);
CREATE INDEX IF NOT EXISTS reservations_owner_recent ON reservations (owner, saved_at DESC);
CREATE TABLE IF NOT EXISTS reservation_mail (
  reference text PRIMARY KEY REFERENCES reservations(reference),
  status text NOT NULL CHECK (status IN ('captured', 'failed', 'queued')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt timestamptz NOT NULL DEFAULT now(),
  error text NOT NULL DEFAULT '',
  subject text,
  captured_at timestamptz,
  message_id text UNIQUE,
  CHECK ((status = 'captured') = (captured_at IS NOT NULL)),
  CHECK (status <> 'captured' OR (subject IS NOT NULL AND message_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS reservation_mail_queue ON reservation_mail (next_attempt) WHERE status = 'queued';

CREATE TABLE IF NOT EXISTS venue_request_limits (
  bucket text PRIMARY KEY,
  hits integer NOT NULL CHECK (hits > 0),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS venue_request_limit_expiry ON venue_request_limits(expires_at);

CREATE TABLE IF NOT EXISTS site_revisions (
  owner text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  content jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'published', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, version)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_publish_per_site ON site_revisions(owner) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS site_workspaces (
  owner text PRIMARY KEY,
  draft jsonb NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  published_version integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner, published_version) REFERENCES site_revisions(owner, version),
  CHECK (version >= published_version)
);
