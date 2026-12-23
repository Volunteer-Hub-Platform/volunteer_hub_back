DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'full_name'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'name'
  ) THEN
    ALTER TABLE users RENAME COLUMN full_name TO name;
  END IF;
END $$;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS location VARCHAR(200);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE activities
  ADD COLUMN IF NOT EXISTS category VARCHAR(80);

ALTER TABLE activities
  ADD COLUMN IF NOT EXISTS volunteers_needed INTEGER;

ALTER TABLE activities
  ALTER COLUMN volunteers_needed SET DEFAULT 1;

UPDATE activities
SET volunteers_needed = 1
WHERE volunteers_needed IS NULL;

ALTER TABLE activities
  ALTER COLUMN volunteers_needed SET NOT NULL;

ALTER TABLE activities
  ADD COLUMN IF NOT EXISTS organization_id BIGINT;

ALTER TABLE activities
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
