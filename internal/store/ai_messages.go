package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"strings"
	"time"

	"github.com/muonsoft/clog"
	"github.com/muonsoft/errors"

	"github.com/mechastrider/comm-relay/internal/config"
)

// ErrAIConflict indicates a stale revision, duplicate source or full dedupe table.
var ErrAIConflict = errors.New("AI message state conflict")

// ErrGreetingReserved indicates that another job owns this encounter.
var ErrGreetingReserved = errors.New("greeting already reserved")

// AIRecord stores versioned opaque service data without coupling storage to providers.
type AIRecord struct {
	ExternalJob, Fingerprint *string
	Greeting                 bool
	ViewerID, SessionID      string
	ID                       string
	Revision                 int
	State                    string
	CreatedAt                time.Time
	UpdatedAt                time.Time
	Payload                  []byte
}

// CreateAIRecord atomically reserves a source identity and inserts a job.
func (s *Store) CreateAIRecord(ctx context.Context, r AIRecord, sourceKey string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return errors.Errorf("begin AI record: %w", err)
	}
	defer rollbackUnlessDone(tx)
	var count int
	if err = tx.QueryRowContext(ctx, "SELECT count(*) FROM ai_message_dedupe").Scan(&count); err != nil {
		return errors.Errorf("count AI dedupe: %w", err)
	}
	if count >= 100000 {
		return ErrAIConflict
	}
	result, err := tx.ExecContext(ctx, "INSERT OR IGNORE INTO ai_message_dedupe(source_key,created_at,external_job,fingerprint) VALUES (?,?,?,?)", sourceKey, r.CreatedAt.UTC().Format(time.RFC3339Nano), r.ExternalJob, r.Fingerprint)
	if err != nil {
		return errors.Errorf("insert AI dedupe: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return errors.Errorf("read AI dedupe count: %w", err)
	}
	if n == 0 {
		return ErrAIConflict
	}
	_, err = tx.ExecContext(ctx, "INSERT INTO ai_message_jobs(id,revision,state,created_at,updated_at,payload) VALUES (?,?,?,?,?,?)", r.ID, r.Revision, r.State, r.CreatedAt.UTC().Format(time.RFC3339Nano), r.UpdatedAt.UTC().Format(time.RFC3339Nano), string(r.Payload))
	if err != nil {
		return errors.Errorf("insert AI record: %w", err)
	}
	if r.Greeting && r.State == "queued" {
		res, e := tx.ExecContext(ctx, "INSERT INTO host_greetings(viewer_id,session_id,job_id) SELECT id,?,? FROM viewers WHERE id=? AND hidden=0 ON CONFLICT(viewer_id,session_id) DO NOTHING", r.SessionID, r.ID, r.ViewerID)
		if e != nil {
			return errors.Errorf("reserve host greeting: %w", e)
		}
		n, e := res.RowsAffected()
		if e != nil {
			return errors.Errorf("check host reservation: %w", e)
		}
		if n == 0 {
			return ErrGreetingReserved
		}
	}
	if err = tx.Commit(); err != nil {
		return errors.Errorf("commit AI record: %w", err)
	}
	return nil
}

// ReplyProgression identifies the recipient of a committed reply.
type ReplyProgression struct {
	ViewerID string
	Bundle   ProgressionResultBundle
}

// UpdateAIRecord commits a compare-and-swap state transition.
func (s *Store) UpdateAIRecord(ctx context.Context, r AIRecord, expected int) error {
	return updateAIRecord(ctx, s.db, r, expected)
}

func updateAIRecord(ctx context.Context, db interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
}, r AIRecord, expected int) error {
	query := "UPDATE ai_message_jobs SET revision=?,state=?,updated_at=?,payload=? WHERE id=? AND revision=?"
	greetingDispatch := r.Greeting && r.State == "dispatched"
	if greetingDispatch {
		query += " AND EXISTS (SELECT 1 FROM host_greetings g JOIN stream_sessions s ON s.id=g.session_id WHERE g.job_id=ai_message_jobs.id AND g.dispatched=0 AND s.ended_at IS NULL)"
	}
	res, err := db.ExecContext(ctx, query, r.Revision, r.State, r.UpdatedAt.UTC().Format(time.RFC3339Nano), string(r.Payload), r.ID, expected)
	if err != nil {
		return errors.Errorf("update AI record: %w", err)
	}
	n, err := res.RowsAffected()
	if err != nil {
		return errors.Errorf("read AI update count: %w", err)
	}
	if n != 1 {
		if greetingDispatch {
			return ErrGreetingReserved
		}
		return ErrAIConflict
	}
	return nil
}

// AIRecords loads the bounded local job audit in newest-first order.
func (s *Store) AIRecords(ctx context.Context) ([]AIRecord, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT id,revision,state,created_at,updated_at,payload FROM ai_message_jobs ORDER BY created_at DESC,id DESC")
	if err != nil {
		return nil, errors.Errorf("list AI records: %w", err)
	}
	defer func() {
		if closeErr := rows.Close(); closeErr != nil {
			clog.Errorf(ctx, "close AI rows: %w", closeErr)
		}
	}()
	records := []AIRecord{}
	for rows.Next() {
		var r AIRecord
		var created, updated string
		if err = rows.Scan(&r.ID, &r.Revision, &r.State, &created, &updated, &r.Payload); err != nil {
			return nil, errors.Errorf("scan AI record: %w", err)
		}
		r.CreatedAt, err = time.Parse(time.RFC3339Nano, created)
		if err != nil {
			return nil, errors.Errorf("parse AI created time: %w", err)
		}
		r.UpdatedAt, err = time.Parse(time.RFC3339Nano, updated)
		if err != nil {
			return nil, errors.Errorf("parse AI updated time: %w", err)
		}
		records = append(records, r)
	}
	if err = rows.Err(); err != nil {
		return nil, errors.Errorf("read AI records: %w", err)
	}
	return records, nil
}

// DeleteAIRecord removes only terminal job records.
func (s *Store) DeleteAIRecord(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM ai_message_jobs WHERE id=? AND state IN ('skipped','rejected','expired','canceled','failed','dispatched')", id)
	if err != nil {
		return errors.Errorf("delete AI record: %w", err)
	}
	return nil
}

// PruneAIDedupe expires source identities after the retention period.
func (s *Store) PruneAIDedupe(ctx context.Context, now time.Time) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM ai_message_dedupe WHERE created_at < ?", now.Add(-7*24*time.Hour).UTC().Format(time.RFC3339Nano))
	if err != nil {
		return errors.Errorf("prune AI dedupe: %w", err)
	}
	return nil
}

func rollbackUnlessDone(tx *sql.Tx) {
	if err := tx.Rollback(); err != nil && !errors.Is(err, sql.ErrTxDone) {
		clog.Errorf(context.Background(), "rollback AI transaction: %w", err)
	}
}

// SaveAITrace stores the local body of one opted-in provider call.
func (s *Store) SaveAITrace(ctx context.Context, id string, expires int64, payload string) error {
	_, err := s.db.ExecContext(ctx, "INSERT INTO ai_call_traces(job_id,expires,payload) VALUES(?,?,?)", id, expires, payload)
	return err
}

// AITraces lists unexpired captures in original call order.
func (s *Store) AITraces(ctx context.Context, id string, now int64) ([]json.RawMessage, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT payload FROM ai_call_traces WHERE job_id=? AND expires>? ORDER BY id", id, now)
	if err != nil {
		return nil, err
	}
	defer func() {
		if err := rows.Close(); err != nil {
			clog.Errorf(ctx, "close AI trace rows: %w", err)
		}
	}()
	var traces []json.RawMessage
	for rows.Next() {
		var data string
		if err := rows.Scan(&data); err != nil {
			return nil, err
		}
		traces = append(traces, json.RawMessage(data))
	}
	return traces, rows.Err()
}

// TrimAITraces expires captures or clears them at operator request.
func (s *Store) TrimAITraces(ctx context.Context, now int64, all bool) error {
	_, err := s.db.ExecContext(ctx, "DELETE FROM ai_call_traces WHERE expires<=? OR ?", now, all)
	return err
}

// DispatchAIResponse stores the final job transition, deduplicated reply
// fact and any resulting unlocks in one transaction, independent of audit TTL.
func (s *Store) DispatchAIResponse(ctx context.Context, r AIRecord, previous int, platform, messageID, name string, response config.ReactionFilter) (*ReplyProgression, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.ensureOpenSessionLocked(r.UpdatedAt); err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, errors.Errorf("begin character reply: %w", err)
	}
	defer rollbackUnlessDone(tx)
	if err = updateAIRecord(ctx, tx, r, previous); err != nil {
		return nil, err
	}
	id := r.ViewerID
	if user, ok := strings.CutPrefix(id, platform+":"); ok && user != "" {
		err = tx.QueryRow("SELECT viewer_id FROM viewer_identities WHERE platform=? AND user_id=?", platform, user).Scan(&id)
		if errors.Is(err, sql.ErrNoRows) {
			id, _, err = s.upsertIdentityLocked(tx, ChatIdentity{Platform: platform, UserID: user, Username: name, DisplayName: name}, formatTime(r.UpdatedAt), r.UpdatedAt)
		}
		if err != nil {
			return nil, errors.Errorf("resolve reply identity: %w", err)
		}
	}
	// A viewer may have been merged while this reply awaited approval.
	err = tx.QueryRow(`WITH RECURSIVE linked(id) AS (SELECT ? UNION SELECT into_id FROM viewer_merges JOIN linked ON from_id=linked.id) SELECT viewers.id FROM linked JOIN viewers USING(id) WHERE hidden=0 LIMIT 1`, id).Scan(&id)
	var result *ReplyProgression
	if err == nil {
		if id != r.ViewerID {
			if _, err = tx.Exec("UPDATE ai_message_jobs SET payload=json_set(payload,'$.viewer_id',?) WHERE id=?", id, r.ID); err != nil {
				return nil, errors.Errorf("bind dispatched reply to viewer: %w", err)
			}
		}
		// Connectors without a message ID still have an immutable local job ID.
		if messageID == "" {
			platform = ""
			messageID = r.ID
		}
		result = &ReplyProgression{ViewerID: id}
		inserted, e := tx.Exec(`INSERT INTO ai_response_facts(platform,message_id,viewer_id,response_type,character_id,image_id,rule_id) VALUES(?,?,?,?,?,?,?) ON CONFLICT(platform,message_id) DO NOTHING`, platform, messageID, id, response.ResponseType, response.CharacterID, response.ImageID, response.RuleID)
		if e != nil {
			return nil, errors.Errorf("record AI response: %w", e)
		}
		count, e := inserted.RowsAffected()
		if e != nil {
			return nil, errors.Errorf("count AI response: %w", e)
		}
		if count > 0 {
			metrics := []ProgressionMetric{ProgressionMetricAIResponseCount}
			if response.ResponseType == "character_reply" {
				if _, e := tx.Exec("INSERT INTO character_reply_facts(platform,message_id,viewer_id,character_id) VALUES(?,?,?,?)", platform, messageID, id, response.CharacterID); e != nil {
					return nil, errors.Errorf("record addressed reply: %w", e)
				}
				metrics = append(metrics, ProgressionMetricCharacterReplyCount)
			}
			var evaluations []ProgressionEvaluationResult
			for _, metric := range metrics {
				evaluation, e := s.evaluateProgressionLocked(tx, ProgressionEvaluationInput{ViewerID: id, CauseMetric: metric, Response: &response, Now: r.UpdatedAt})
				if e != nil {
					return nil, e
				}
				evaluations = append(evaluations, evaluation)
			}
			result.Bundle = newProgressionResultBundle(evaluations...)
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, errors.Errorf("resolve merged reply viewer: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return nil, errors.Errorf("commit character reply: %w", err)
	}
	return result, nil
}

// ExternalAdmission checks replay before applying the rolling quota.
func (s *Store) ExternalAdmission(ctx context.Context, key string, now time.Time) (id, fingerprint string, count int, oldest, last time.Time, err error) {
	err = s.db.QueryRowContext(ctx, "SELECT external_job,fingerprint FROM ai_message_dedupe WHERE source_key=? AND external_job IS NOT NULL", key).Scan(&id, &fingerprint)
	if !errors.Is(err, sql.ErrNoRows) {
		return
	}
	var first, latest string
	err = s.db.QueryRowContext(ctx, "SELECT count(*),coalesce(min(created_at),''),coalesce(max(created_at),'') FROM ai_message_dedupe WHERE external_job IS NOT NULL AND created_at>?", now.UTC().Add(-time.Hour).Format(time.RFC3339Nano)).Scan(&count, &first, &latest)
	if err == nil && count > 0 {
		oldest, err = time.Parse(time.RFC3339Nano, first)
		if err == nil {
			last, err = time.Parse(time.RFC3339Nano, latest)
		}
	}
	return
}
