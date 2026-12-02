CREATE TABLE IF NOT EXISTS pocket_reward_accounts (
  pocket_option_id TEXT PRIMARY KEY CHECK (pocket_option_id ~ '^[0-9]{7,12}$'),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
