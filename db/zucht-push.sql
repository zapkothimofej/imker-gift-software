-- Web Push for Zucht reminders. Requires db/beta.sql (beta_accounts) and beta_zucht.
CREATE TABLE IF NOT EXISTS beta_zucht_push (
  endpoint text PRIMARY KEY CHECK (endpoint ~ '^https://' AND length(endpoint) <= 2048),
  account_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  auth text NOT NULL CHECK (length(auth) BETWEEN 1 AND 256),
  p256dh text NOT NULL CHECK (length(p256dh) BETWEEN 1 AND 256),
  lang text NOT NULL CHECK (lang IN ('de','ru')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS beta_zucht_push_account ON beta_zucht_push (account_id);
ALTER TABLE beta_zucht_push ENABLE ROW LEVEL SECURITY;

-- One send per endpoint and day. A claim is a 10 minute lease; delivered_at makes it final.
-- Kept independent of beta_zucht_push so unsubscribe + resubscribe cannot send twice a day.
CREATE TABLE IF NOT EXISTS beta_zucht_push_sends (
  endpoint text NOT NULL,
  day date NOT NULL,
  account_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  leased_until timestamptz NOT NULL,
  delivered_at timestamptz,
  PRIMARY KEY (endpoint, day)
);
CREATE INDEX IF NOT EXISTS beta_zucht_push_sends_account ON beta_zucht_push_sends (account_id);
ALTER TABLE beta_zucht_push_sends ENABLE ROW LEVEL SECURITY;
-- No client policies. Only the server connects to PostgreSQL.
