ALTER TABLE ritmo.users ADD COLUMN IF NOT EXISTS google_subject TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_google_subject ON ritmo.users(google_subject);
