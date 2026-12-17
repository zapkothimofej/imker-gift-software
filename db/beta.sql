CREATE TABLE IF NOT EXISTS beta_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL CHECK (email = lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  seat smallint NOT NULL CHECK (seat BETWEEN 1 AND 15),
  UNIQUE (platform,seat),
  activated_at timestamptz
);
ALTER TABLE beta_accounts ADD COLUMN IF NOT EXISTS clerk_user_id text UNIQUE;
ALTER TABLE beta_accounts ENABLE ROW LEVEL SECURITY;
-- No client policies. Only the server connects to PostgreSQL.
ALTER TABLE IF EXISTS beta_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS beta_journals (
  account_id uuid PRIMARY KEY REFERENCES beta_accounts(id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision > 0),
  journal jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beta_journals ENABLE ROW LEVEL SECURITY;

-- One counter per seat, reset lazily on the next UTC day.
ALTER TABLE beta_accounts ADD COLUMN IF NOT EXISTS dictation_day date;
ALTER TABLE beta_accounts ADD COLUMN IF NOT EXISTS dictation_count integer NOT NULL DEFAULT 0;

-- Web accounts do not consume either platform's invitation quota.
ALTER TABLE beta_accounts DROP CONSTRAINT IF EXISTS beta_accounts_platform_check,
  ALTER COLUMN seat DROP NOT NULL,
  ADD CONSTRAINT beta_accounts_platform_check CHECK (
    (platform = 'web' AND seat IS NULL AND clerk_user_id IS NOT NULL)
    OR (platform IN ('ios','android') AND seat IS NOT NULL)
  );

-- Keep the last 20 committed versions, including uploads from older app builds.
CREATE TABLE IF NOT EXISTS journal_versions (
  account_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  journal jsonb NOT NULL,
  saved_at timestamptz NOT NULL,
  PRIMARY KEY(account_id, revision)
);
ALTER TABLE journal_versions ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.archive_medova_journal() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO public.journal_versions(account_id, revision, journal, saved_at)
    VALUES (NEW.account_id, NEW.revision, NEW.journal, NEW.updated_at)
    ON CONFLICT DO NOTHING;
  DELETE FROM public.journal_versions
    WHERE account_id=NEW.account_id AND revision <= NEW.revision-20;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER medova_journal_history AFTER INSERT OR UPDATE ON beta_journals
  FOR EACH ROW EXECUTE FUNCTION public.archive_medova_journal();
INSERT INTO journal_versions(account_id,revision,journal,saved_at)
  SELECT account_id,revision,journal,updated_at FROM beta_journals ON CONFLICT DO NOTHING;

-- Sandbox only. One checkout per mobile account, never an entitlement for live data.
CREATE TABLE IF NOT EXISTS beta_dodo_test (
  account_id uuid PRIMARY KEY REFERENCES beta_accounts(id) ON DELETE CASCADE,
  customer_id text UNIQUE NOT NULL,
  checkout_url text,
  checkout_created_at timestamptz
);
ALTER TABLE beta_dodo_test ADD COLUMN IF NOT EXISTS checkout_product text;
ALTER TABLE beta_dodo_test ENABLE ROW LEVEL SECURITY;

-- Immutable attachments stay out of journal snapshots and revision history.
CREATE TABLE IF NOT EXISTS journal_photos (
  account_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  note_id text NOT NULL,
  slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 2),
  jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 4 AND 1500000),
  PRIMARY KEY (account_id, note_id, slot)
);
ALTER TABLE journal_photos ENABLE ROW LEVEL SECURITY;
