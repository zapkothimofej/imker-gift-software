-- Separate breeding state (Zuchtstand) per account, guarded by revision CAS.
CREATE TABLE IF NOT EXISTS beta_zucht (
  account_id uuid PRIMARY KEY REFERENCES beta_accounts(id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision > 0),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE beta_zucht ENABLE ROW LEVEL SECURITY;
-- No client policies. Only the server connects to PostgreSQL.
