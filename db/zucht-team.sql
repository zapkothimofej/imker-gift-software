-- Each existing account can grant another verified web account edit access to its Zuchtstand only.
CREATE TABLE IF NOT EXISTS beta_zucht_team (
  owner_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES beta_accounts(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,member_id),
  CHECK(owner_id<>member_id)
);
ALTER TABLE beta_zucht_team ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS beta_zucht_team_member ON beta_zucht_team(member_id);
