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
