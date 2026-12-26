package store

import (
	"database/sql"
	"encoding/json"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
)

// ErrAchievementDependency indicates an invalid edge in the active catalog.
var ErrAchievementDependency = errors.Errorf("invalid achievement dependency: %w", ErrProgressionValidation)

// ErrAchievementCycle identifies a direct or indirect self-reference.
var ErrAchievementCycle = errors.Errorf("achievement cycle: %w", ErrAchievementDependency)

type collection struct {
	id, name, description string
	revision              int
	enabled               bool
	requires              []string
}

// Check the whole graph, including disabled rules, and emit prerequisites first.
func collectionOrder(q interface {
	Query(string, ...any) (*sql.Rows, error)
}, excluding string) ([]collection, error) {
	rows, err := q.Query(`SELECT d.id,d.name,d.description,d.enabled,r.revision,r.metric,r.subject_ids
 FROM achievement_definitions d JOIN achievement_revisions r ON r.achievement_id=d.id AND r.revision=d.active_revision
 WHERE d.deleted_at IS NULL AND d.id<>? ORDER BY d.id`, excluding)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	catalog := map[string]collection{}
	var roots []string
	for rows.Next() {
		var c collection
		var ids sql.NullString
		var metric ProgressionMetric
		if err := rows.Scan(&c.id, &c.name, &c.description, &c.enabled, &c.revision, &metric, &ids); err != nil {
			return nil, err
		}
		if metric == ProgressionMetricAchievementAll {
			if err := json.Unmarshal([]byte(ids.String), &c.requires); err != nil {
				return nil, err
			}
			roots = append(roots, c.id)
		}
		catalog[c.id] = c
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var ordered []collection
	visiting, done := map[string]bool{}, map[string]bool{}
	var visit func(string) error
	visit = func(id string) error {
		if done[id] {
			return nil
		}
		if visiting[id] {
			return errors.Errorf("cycle at %s: %w", id, ErrAchievementCycle)
		}
		visiting[id] = true
		c := catalog[id]
		for _, dep := range c.requires {
			if _, ok := catalog[dep]; !ok {
				return errors.Errorf("%s requires %s: %w", id, dep, ErrAchievementDependency)
			}
			if err := visit(dep); err != nil {
				return err
			}
		}
		done[id] = true
		if len(c.requires) > 0 {
			ordered = append(ordered, c)
		}
		return nil
	}
	for _, id := range roots {
		if err := visit(id); err != nil {
			return nil, err
		}
	}
	return ordered, nil
}

func evaluateCollections(tx *sql.Tx, input ProgressionEvaluationInput, session sql.NullString, result *ProgressionEvaluationResult) error {
	ordered, err := collectionOrder(tx, "")
	if err != nil || len(ordered) == 0 {
		return err
	}
	rows, err := tx.Query(`SELECT achievement_id,COUNT(*) FROM viewer_achievement_unlocks WHERE viewer_id=? GROUP BY achievement_id`, input.ViewerID)
	if err != nil {
		return err
	}
	defer func() { _ = rows.Close() }()
	counts := map[string]int{}
	for rows.Next() {
		var id string
		var count int
		if err := rows.Scan(&id, &count); err != nil {
			return err
		}
		counts[id] = count
	}
	if err := rows.Err(); err != nil {
		return err
	}
	// A repeated prerequisite must not announce an already satisfied pending backfill.
	fresh := map[string]bool{}
	for _, u := range result.Unlocks {
		counts[u.AchievementID]--
		fresh[u.AchievementID] = counts[u.AchievementID] == 0
	}
	for _, c := range ordered {
		if !c.enabled {
			continue
		}
		triggered := input.Backfilled
		complete := true
		for _, id := range c.requires {
			if counts[id] == 0 && !fresh[id] {
				complete = false
				break
			}
			triggered = triggered || fresh[id]
		}
		if !complete || !triggered {
			continue
		}
		u := AchievementUnlock{ID: uuid.NewString(), ViewerID: input.ViewerID, SessionID: session.String, AchievementID: c.id, Revision: c.revision, Occurrence: 1, ProgressValue: len(c.requires), Name: c.name, Description: c.description, Backfilled: input.Backfilled, UnlockedAt: input.Now.UTC()}
		inserted, err := insertAchievementUnlock(tx, u, session)
		if err != nil {
			return err
		}
		if inserted {
			fresh[c.id] = counts[c.id] == 0
			result.Unlocks = append(result.Unlocks, u)
		}
	}
	return nil
}
