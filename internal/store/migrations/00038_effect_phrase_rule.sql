-- +goose Up
ALTER TABLE commands ADD COLUMN phrase_rule TEXT;

CREATE INDEX commands_phrase_effects ON commands(trigger) WHERE enabled=1 AND phrase_rule IS NOT NULL;

-- +goose Down
DROP INDEX commands_phrase_effects;
ALTER TABLE commands DROP COLUMN phrase_rule;
