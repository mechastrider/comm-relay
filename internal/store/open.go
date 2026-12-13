package store

import (
	"context"
	"database/sql"
	"embed"
	"path/filepath"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
	"github.com/pressly/goose/v3"

	_ "github.com/mechastrider/comm-relay/internal/store/migrations" // register Go migrations

	_ "modernc.org/sqlite" // register pure-Go SQLite driver
)

//go:embed migrations/*.sql
var embedMigrations embed.FS

// Legacy Goose mutates registered Go migrations while collecting them.
var migrationMu sync.Mutex

func migrateStore(db *sql.DB, version int) error {
	migrationMu.Lock()
	defer migrationMu.Unlock()
	goose.SetBaseFS(embedMigrations)
	if err := goose.SetDialect("sqlite3"); err != nil {
		return err
	}
	if version == 35 || version == 36 {
		// Early effects builds used these numbers before the dev migrations landed.
		// Remove only markers whose canonical schema is missing, so Goose replays them.
		_, err := db.Exec(`DELETE FROM goose_db_version
 WHERE EXISTS (SELECT 1 FROM pragma_table_info('commands') WHERE name = 'effect_density_pct')
 AND ((version_id = 35 AND NOT EXISTS (SELECT 1 FROM pragma_table_info('achievement_revisions') WHERE name = 'subject_ids'))
 OR (version_id = 36 AND NOT EXISTS (SELECT 1 FROM sqlite_schema WHERE name = 'ai_response_facts')))`)
		if err != nil {
			return errors.Errorf("reconcile effects branch migration history: %w", err)
		}
	}
	return goose.Up(db, "migrations")
}

// Store is the local SQLite viewer stats database.
type Store struct {
	visibilityMu               sync.Mutex
	hiddenAccounts             map[[2]string]bool
	profileRevision            int64
	simulation                 bool
	mu                         sync.Mutex
	db                         *sql.DB
	path                       string
	openSessionID              string
	openSessionStartedAt       time.Time
	interactionEventInsertHook func() error
	mergeHook                  func() error
	recapCaptureHook           func()
}

func sqliteDSN(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", errors.Errorf("resolve database path: %w", err)
	}

	dsn := "file:" + filepath.ToSlash(abs) +
		"?_pragma=busy_timeout(5000)" +
		"&_pragma=foreign_keys(1)" +
		"&_pragma=journal_mode(WAL)"

	return dsn, nil
}

// OpenOptions controls one-time store bootstrap behavior.
type OpenOptions struct {
	// TimeLocale is the operator interface locale (ru-RU or en-GB) used when
	// initializing starter commands and awards on a new database file.
	TimeLocale    string
	BackupProfile bool
}

func resolvedOpenLocale(locale string) string {
	return normalizeStarterLocale(locale)
}

// Open opens or creates the SQLite database at path, runs migrations, and ensures an open session.
func Open(path string, opts OpenOptions) (*Store, error) {
	if err := registerUnicodeLower(); err != nil {
		return nil, err
	}

	if err := inspectProfile(path, opts.BackupProfile); err != nil {
		return nil, err
	}
	dsn, err := sqliteDSN(path)
	if err != nil {
		return nil, err
	}

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, errors.Errorf("open sqlite database: %w", err)
	}
	db.SetMaxOpenConns(1)

	gooseVersionBefore, err := currentGooseVersion(db)
	if err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("read database version: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("read database version: %w", err)
	}
	if err := prepareStarterCatalogBootstrap(db, gooseVersionBefore, resolvedOpenLocale(opts.TimeLocale)); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("prepare store bootstrap: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("prepare store bootstrap: %w", err)
	}

	if err := migrateStore(db, gooseVersionBefore); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("run migrations: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("run migrations: %w", err)
	}

	s := &Store{
		db:   db,
		path: path,
	}

	if err := s.ensureOpenSessionLocked(time.Now()); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure open session: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure open session: %w", err)
	}

	if err := s.ensureStarterCatalogLocked(); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure starter catalog: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure starter catalog: %w", err)
	}
	if err := s.ensureGreetingDefinitionsLocked(resolvedOpenLocale(opts.TimeLocale)); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure greeting definitions: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure greeting definitions: %w", err)
	}
	if err := s.ensureProgressionBootstrapLocked(resolvedOpenLocale(opts.TimeLocale)); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure progression bootstrap: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure progression bootstrap: %w", err)
	}
	if err := s.ensureSocialCatalogBootstrapLocked(); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure social catalog bootstrap: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure social catalog bootstrap: %w", err)
	}
	if err := s.ensureOnPointCatalogBootstrapLocked(resolvedOpenLocale(opts.TimeLocale)); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure on-point catalog bootstrap: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure on-point catalog bootstrap: %w", err)
	}

	if err := s.ensureLoreExpertCatalogBootstrapLocked(); err != nil {
		closeErr := db.Close()
		if closeErr != nil {
			return nil, errors.Errorf("ensure lore expert catalog bootstrap: %w (close database: %w)", err, closeErr)
		}
		return nil, errors.Errorf("ensure lore expert catalog bootstrap: %w", err)
	}

	return s, nil
}

// Close closes the underlying database connection.
func (s *Store) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.db == nil {
		return nil
	}

	err := s.db.Close()
	s.db = nil
	if err != nil {
		return errors.Errorf("close sqlite database: %w", err)
	}

	return nil
}

func formatTime(t time.Time) string {
	return t.UTC().Format(time.RFC3339Nano)
}

func parseTime(raw string) (time.Time, error) {
	t, err := time.Parse(time.RFC3339Nano, raw)
	if err != nil {
		return time.Time{}, errors.Errorf("parse time %q: %w", raw, err)
	}

	return t, nil
}

func (s *Store) openSessionLocked() (string, error) {
	return s.openSessionQuerierLocked(s.db)
}

func (s *Store) openSessionQuerierLocked(q rowQuerier) (string, error) {
	if s.openSessionID != "" {
		return s.openSessionID, nil
	}

	var id string
	err := q.QueryRow(`SELECT id FROM stream_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1`).Scan(&id)
	if err == nil {
		s.openSessionID = id
		return id, nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return "", sql.ErrNoRows
	}

	return "", errors.Errorf("query open session: %w", err)
}

func (s *Store) openSessionContextQuerierLocked(ctx context.Context, q contextRowQuerier) (string, error) {
	if s.openSessionID != "" {
		return s.openSessionID, nil
	}

	var id string
	err := q.QueryRowContext(ctx, `SELECT id FROM stream_sessions WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1`).Scan(&id)
	if err == nil {
		s.openSessionID = id
		return id, nil
	}
	if errors.Is(err, sql.ErrNoRows) {
		return "", sql.ErrNoRows
	}

	return "", errors.Errorf("query open session: %w", err)
}

// CurrentSessionID returns the open stream session id when one exists.
func (s *Store) CurrentSessionID() (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.db == nil {
		return "", ErrStoreUnavailable
	}

	sessionID, err := s.openSessionLocked()
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrSessionNotFound
	}
	if err != nil {
		return "", errors.Errorf("lookup current session: %w", err)
	}

	return sessionID, nil
}

func (s *Store) ensureOpenSessionLocked(now time.Time) error {
	_, err := s.openSessionLocked()
	if err == nil {
		return nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return errors.Errorf("lookup open session: %w", err)
	}

	return s.insertOpenSessionLocked(now, "")
}

func (s *Store) insertOpenSessionLocked(now time.Time, title string) error {
	sessionID := uuid.NewString()
	startedAt := formatTime(now)
	if _, err := s.db.Exec(
		`INSERT INTO stream_sessions (id, started_at, ended_at, title) VALUES (?, ?, NULL, ?)`,
		sessionID,
		startedAt,
		title,
	); err != nil {
		return errors.Errorf("insert open session: %w", err)
	}

	s.openSessionID = sessionID
	s.openSessionStartedAt = now
	return nil
}

// EnsureOpenSession creates an open stream session when none exists.
func (s *Store) EnsureOpenSession(now time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	return s.ensureOpenSessionLocked(now)
}

// StartSession ends the current open session and starts a new empty one.
func (s *Store) StartSession(now time.Time) error {
	return s.StartNamedSession(now, "")
}

// StartNamedSession ends the current open session and starts a new one with an optional operator title.
// The title is stored on the new session. An empty title is kept. Invalid titles do not end the current session.
func (s *Store) StartNamedSession(now time.Time, title string) error {
	return s.StartSessionWithTimer(now, title, nil)
}

// StartSessionWithTimer inherits the previous settings if no override was supplied.
func (s *Store) StartSessionWithTimer(now time.Time, title string, settings *TimerSettings) error {
	if settings != nil && !validDuration(settings.Duration) {
		return ErrTimerInput
	}
	title, err := normalizeSessionTitle(title)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	return s.startSessionLocked(now, title, settings)
}

// StartSessionOnNewDay opens one untitled session when activity advances the stats day.
func (s *Store) StartSessionOnNewDay(now time.Time, resetHour int) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.openSessionStartedAt.IsZero() {
		var raw string
		if err := s.db.QueryRow(`SELECT started_at FROM stream_sessions WHERE ended_at IS NULL`).Scan(&raw); err != nil {
			return false, errors.Errorf("read open session start: %w", err)
		}
		started, err := parseTime(raw)
		if err != nil {
			return false, err
		}
		s.openSessionStartedAt = started
	}
	if DayKey(now.Local(), resetHour) <= DayKey(s.openSessionStartedAt.Local(), resetHour) {
		return false, nil
	}
	if err := s.startSessionLocked(now, "", nil); err != nil {
		return false, err
	}
	return true, nil
}

func (s *Store) startSessionLocked(now time.Time, title string, settings *TimerSettings) error {
	tx, err := s.db.Begin()
	if err != nil {
		return errors.Errorf("begin session transition: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	previous, err := s.openSessionQuerierLocked(tx)
	if err != nil {
		return err
	}
	timer, err := readTimer(tx, previous)
	if err != nil {
		return err
	}
	if settings != nil {
		timer.TimerSettings = *settings
	}
	timer.reset(now)
	at := formatTime(now)
	if _, err := tx.Exec(`UPDATE stream_sessions SET ended_at = ? WHERE ended_at IS NULL`, at); err != nil {
		return errors.Errorf("end current session: %w", err)
	}
	id := uuid.NewString()
	if _, err := tx.Exec(`INSERT INTO stream_sessions (id, started_at, title) VALUES (?, ?, ?)`, id, at, title); err != nil {
		return errors.Errorf("insert open session: %w", err)
	}
	timer.SessionID = id
	timer.Revision = 1
	if err := saveTimer(tx, timer); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return errors.Errorf("commit session transition: %w", err)
	}
	s.openSessionID = id
	s.openSessionStartedAt = now
	return nil
}
