-- Sandbox only. Never use this table to enforce production access.
CREATE TABLE IF NOT EXISTS premium_test (
  account_id uuid PRIMARY KEY REFERENCES beta_accounts(id) ON DELETE CASCADE,
  customer_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  product text,
  expires_at timestamptz,
  cancelled boolean NOT NULL DEFAULT false,
  checked_at timestamptz
);
ALTER TABLE premium_test ENABLE ROW LEVEL SECURITY;
