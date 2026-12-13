-- +goose Up
ALTER TABLE progression_alert_settings ADD COLUMN host_voice INTEGER NOT NULL DEFAULT 0;

-- +goose Down
ALTER TABLE progression_alert_settings DROP COLUMN host_voice;
