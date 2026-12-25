ALTER TABLE ratings ADD COLUMN created_at TEXT;
UPDATE ratings SET created_at = updated_at WHERE created_at IS NULL;
ALTER TABLE ratings ADD COLUMN ip_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_ratings_ip_updated ON ratings (ip_hash, updated_at);
CREATE INDEX IF NOT EXISTS idx_ratings_user_updated ON ratings (user_id, updated_at);