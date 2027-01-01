-- Wallets redesign. Money enters through Household (members' contributions) and
-- moves between wallets; expenses come out of a wallet. The user chose to start
-- fresh, so the old entries (ATM, card bills, member transfers) are dropped.

-- Household and Cash always exist (fixed ids); reserved wallets (Travel, Savings…)
-- are made by the family and can be closed once empty, never deleted.
CREATE TABLE wallets (
  household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  id           text NOT NULL,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  kind         text NOT NULL CHECK (kind IN ('household', 'cash', 'reserved')),
  closed       boolean NOT NULL DEFAULT false,
  position     integer NOT NULL,
  PRIMARY KEY (household_id, id),
  CHECK (
       (kind = 'household' AND id = 'household' AND NOT closed)
    OR (kind = 'cash' AND id = 'cash' AND NOT closed)
    OR (kind = 'reserved' AND id NOT IN ('household', 'cash'))
  )
);
-- A closed wallet's name can be used again.
CREATE UNIQUE INDEX wallets_open_name_unique ON wallets (household_id, lower(name)) WHERE NOT closed;

INSERT INTO wallets (household_id, id, name, kind, position)
  SELECT id, 'household', 'Household', 'household', 0 FROM households
  UNION ALL
  SELECT id, 'cash', 'Cash', 'cash', 1 FROM households;

DROP TABLE entries;

CREATE TABLE entries (
  household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  id           text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('expense', 'contribution', 'move')),
  date         date NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 9999999999),
  by_member    text NOT NULL,
  cat          text,
  mode         text CHECK (mode IN ('upi', 'card', 'bank', 'cash')),
  from_wallet  text,
  to_wallet    text,
  note         text CHECK (note IS NULL OR length(note) BETWEEN 1 AND 200),
  created_at   bigint NOT NULL CHECK (created_at >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, id),
  FOREIGN KEY (household_id, by_member) REFERENCES members (household_id, id),
  FOREIGN KEY (household_id, cat) REFERENCES categories (household_id, id),
  FOREIGN KEY (household_id, from_wallet) REFERENCES wallets (household_id, id),
  FOREIGN KEY (household_id, to_wallet) REFERENCES wallets (household_id, id),
  -- Each kind carries exactly its own fields (mirrors src/domain/types.ts).
  -- Cash mode is always paid from the Cash wallet, and Cash only pays in cash.
  CHECK (
       (kind = 'expense' AND cat IS NOT NULL AND mode IS NOT NULL AND from_wallet IS NOT NULL AND to_wallet IS NULL
        AND (mode = 'cash') = (from_wallet = 'cash'))
    OR (kind = 'contribution' AND cat IS NULL AND mode IS NULL AND from_wallet IS NULL AND to_wallet IS NULL)
    OR (kind = 'move' AND cat IS NULL AND mode IS NULL AND from_wallet IS NOT NULL AND to_wallet IS NOT NULL
        AND from_wallet <> to_wallet)
  )
);
CREATE INDEX entries_by_date ON entries (household_id, date);
