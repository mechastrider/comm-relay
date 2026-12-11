package store

import (
	"database/sql"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"
)

func TestUpgradeEffectBranchSchema(t *testing.T) {
	for _, version := range []int{35, 36} {
		t.Run(strconv.Itoa(version), func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "profile.db")
			db, err := sql.Open("sqlite", path)
			require.NoError(t, err)
			t.Cleanup(func() { require.NoError(t, db.Close()) })
			goose.SetBaseFS(embedMigrations)
			require.NoError(t, goose.SetDialect("sqlite3"))
			require.NoError(t, goose.UpTo(db, "migrations", 34))
			_, err = db.Exec(`ALTER TABLE commands ADD COLUMN effect_density_pct INTEGER CHECK(effect_density_pct BETWEEN 10 AND 300);
 INSERT INTO commands(id,trigger,enabled,cooldown_seconds,splash_template,action,effect_density_pct) VALUES('snow','snow',1,0,'','effect_snow',175);
 INSERT INTO goose_db_version(version_id,is_applied) VALUES(35,1)`)
			require.NoError(t, err)
			if version == 36 {
				_, err = db.Exec(`ALTER TABLE achievement_revisions ADD COLUMN subject_ids TEXT;
 INSERT INTO goose_db_version(version_id,is_applied) VALUES(36,1)`)
				require.NoError(t, err)
			}
			st, err := Open(path, OpenOptions{})
			require.NoError(t, err)
			require.NoError(t, st.Close())
			var density int
			require.NoError(t, db.QueryRow("SELECT effect_density_pct FROM commands WHERE id='snow'").Scan(&density))
			require.Equal(t, 175, density)
			var count int
			require.NoError(t, db.QueryRow("SELECT count(subject_ids) FROM achievement_revisions").Scan(&count))
			require.NoError(t, db.QueryRow("SELECT count(*) FROM ai_response_facts").Scan(&count))
		})
	}
}
