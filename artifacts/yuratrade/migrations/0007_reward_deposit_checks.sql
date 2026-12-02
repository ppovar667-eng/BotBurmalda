CREATE TABLE IF NOT EXISTS pocket_reward_deposit_checks (
  pocket_option_id TEXT PRIMARY KEY CHECK (pocket_option_id ~ '^[0-9]{7,12}$'),
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_until TIMESTAMPTZ,
  claim_version INTEGER NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_error TEXT CHECK (last_error IN ('api_unavailable', 'not_registered'))
);

CREATE INDEX IF NOT EXISTS pocket_reward_deposit_checks_due_idx
  ON pocket_reward_deposit_checks (next_check_at);
