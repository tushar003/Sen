-- Money in can go straight into Cash (e.g. cash handed over from the shop).
-- A contribution's to_wallet is NULL (Household) or 'cash'. Every other clause
-- of the per-kind CHECK is unchanged (mirrors src/domain/types.ts).
ALTER TABLE entries DROP CONSTRAINT entries_check;
ALTER TABLE entries ADD CONSTRAINT entries_check CHECK (
     (kind = 'expense' AND cat IS NOT NULL AND mode IS NOT NULL AND from_wallet IS NOT NULL AND to_wallet IS NULL
      AND (mode = 'cash') = (from_wallet = 'cash'))
  OR (kind = 'contribution' AND cat IS NULL AND mode IS NULL AND from_wallet IS NULL
      AND (to_wallet IS NULL OR to_wallet = 'cash'))
  OR (kind = 'move' AND cat IS NULL AND mode IS NULL AND from_wallet IS NOT NULL AND to_wallet IS NOT NULL
      AND from_wallet <> to_wallet)
);
