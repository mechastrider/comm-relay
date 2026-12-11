-- +goose Up
ALTER TABLE commands ADD COLUMN effect_density_pct INTEGER CHECK (effect_density_pct BETWEEN 10 AND 300);

-- +goose Down
ALTER TABLE commands DROP COLUMN effect_density_pct;
