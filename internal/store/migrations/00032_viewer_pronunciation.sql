-- +goose Up
ALTER TABLE viewers ADD COLUMN pronunciation TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE viewers DROP COLUMN pronunciation;
