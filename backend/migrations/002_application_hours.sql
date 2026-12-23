ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS volunteer_hours INTEGER NOT NULL DEFAULT 0
  CHECK (volunteer_hours >= 0);

ALTER TABLE applications
  DROP CONSTRAINT IF EXISTS applications_status_check;

ALTER TABLE applications
  ADD CONSTRAINT applications_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'completed'));
