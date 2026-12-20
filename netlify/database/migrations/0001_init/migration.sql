-- Sen: households, members, categories, entries, and the devices that joined.
-- Money is integer paise (bigint). Dates are IST calendar dates.

CREATE TABLE households (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  code       char(6) NOT NULL UNIQUE CHECK (code ~ '^[1-9][0-9]{5}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE members (
  household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  id           text NOT NULL,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  joined       boolean NOT NULL DEFAULT false,
  position     integer NOT NULL,
  PRIMARY KEY (household_id, id)
);
CREATE UNIQUE INDEX members_name_unique ON members (household_id, lower(name));

-- Categories are never deleted, only hidden.
CREATE TABLE categories (
  household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  id           text NOT NULL,
  name         text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  hidden       boolean NOT NULL DEFAULT false,
  position     integer NOT NULL,
  PRIMARY KEY (household_id, id)
);
CREATE UNIQUE INDEX categories_name_unique ON categories (household_id, lower(name));

CREATE TABLE entries (
  household_id uuid NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  id           text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('expense', 'atm', 'transfer')),
  date         date NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 9999999999),
  by_member    text NOT NULL,
  cat          text,
  mode         text CHECK (mode IN ('upi', 'card', 'bank', 'cash')),
  tkind        text CHECK (tkind IN ('card', 'member')),
  to_member    text,
  note         text CHECK (note IS NULL OR length(note) BETWEEN 1 AND 200),
  created_at   bigint NOT NULL CHECK (created_at >= 0),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, id),
  FOREIGN KEY (household_id, by_member) REFERENCES members (household_id, id),
  FOREIGN KEY (household_id, to_member) REFERENCES members (household_id, id),
  FOREIGN KEY (household_id, cat) REFERENCES categories (household_id, id),
  -- Each kind carries exactly its own fields (mirrors src/domain/types.ts).
  CHECK (
       (kind = 'expense'  AND cat IS NOT NULL AND mode IS NOT NULL AND tkind IS NULL AND to_member IS NULL)
    OR (kind = 'atm'      AND cat IS NULL AND mode IS NULL AND tkind IS NULL AND to_member IS NULL)
    OR (kind = 'transfer' AND tkind = 'card' AND cat IS NULL AND mode IS NULL AND to_member IS NULL)
    OR (kind = 'transfer' AND tkind = 'member' AND cat IS NULL AND mode IN ('upi', 'bank', 'cash')
        AND to_member IS NOT NULL AND to_member <> by_member)
  )
);
CREATE INDEX entries_by_date ON entries (household_id, date);

-- A phone that joined a household. Only a hash of its secret token is kept.
CREATE TABLE devices (
  token_hash   text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  household_id uuid NOT NULL,
  member_id    text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen    timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (household_id, member_id) REFERENCES members (household_id, id) ON DELETE CASCADE
);

-- Wrong join codes, to slow down guessing. Keyed by a hash of the caller's IP.
CREATE TABLE join_attempts (
  id      bigserial PRIMARY KEY,
  ip_hash text NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX join_attempts_by_ip ON join_attempts (ip_hash, at);
