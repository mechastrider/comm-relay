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
	// Before merging, both branches shipped a different column at version 35.
	// Complete whichever schema the profile already has without rewriting its rows.
	var hasDensity, hasSubjects bool
	err := tx.QueryRowContext(ctx, `SELECT
 EXISTS(SELECT 1 FROM pragma_table_info('commands') WHERE name = 'effect_density_pct'),
 EXISTS(SELECT 1 FROM pragma_table_info('achievement_revisions') WHERE name = 'subject_ids')`).Scan(&hasDensity, &hasSubjects)
	if err != nil {
		return err
	}
	if !hasSubjects {
		if _, err = tx.ExecContext(ctx, `ALTER TABLE achievement_revisions ADD COLUMN subject_ids TEXT
    CHECK (subject_ids IS NULL OR (
        metric = 'character_reply_count' AND subject_id IS NULL AND repeatable = 0
        AND json_type(subject_ids) = 'array' AND json_array_length(subject_ids) = target
    ));`); err != nil {
			return err
		}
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
