-- +goose Up
ALTER TABLE ai_message_dedupe ADD COLUMN external_job TEXT;
ALTER TABLE ai_message_dedupe ADD COLUMN fingerprint TEXT;
CREATE INDEX external_admissions ON ai_message_dedupe(created_at) WHERE external_job IS NOT NULL;

-- +goose Down
DROP INDEX external_admissions;
ALTER TABLE ai_message_dedupe DROP COLUMN fingerprint;
ALTER TABLE ai_message_dedupe DROP COLUMN external_job;
