package migrations

import (
	"context"
	"database/sql"

	"github.com/pressly/goose/v3"
)

func init() {
	goose.AddMigrationContext(upEffectDensity, downEffectDensity)
}

func upEffectDensity(ctx context.Context, tx *sql.Tx) error {
	// Profiles from the effects branch already carry this column and its values.
	var hasDensity bool
	err := tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM pragma_table_info('commands') WHERE name = 'effect_density_pct')`).Scan(&hasDensity)
	if err != nil {
		return err
	}
	if !hasDensity {
		_, err = tx.ExecContext(ctx, `ALTER TABLE commands ADD COLUMN effect_density_pct INTEGER CHECK (effect_density_pct BETWEEN 10 AND 300);`)
	}
	return err
}

func downEffectDensity(ctx context.Context, tx *sql.Tx) error {
	_, err := tx.ExecContext(ctx, "ALTER TABLE commands DROP COLUMN effect_density_pct")
	return err
}
