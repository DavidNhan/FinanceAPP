CREATE TABLE ledger_vault (
  owner_id TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  write_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE ledger_vault_part (
  owner_id TEXT NOT NULL REFERENCES ledger_vault(owner_id),
  position INTEGER NOT NULL CHECK (position >= 0),
  payload TEXT NOT NULL,
  PRIMARY KEY (owner_id, position)
);
