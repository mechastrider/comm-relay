package store

import (
	"database/sql"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/muonsoft/errors"
)

type execQuerier interface {
	Exec(query string, args ...any) (sql.Result, error)
}

// InteractionEventKind is the persisted interaction event category.
type InteractionEventKind string

const (
	// InteractionEventCommand records a successful chat command fire.
	InteractionEventCommand InteractionEventKind = "command"
	// InteractionEventAward records a successful operator award grant.
	InteractionEventAward InteractionEventKind = "award"
	// InteractionEventActivity records a silent activity XP grant.
	InteractionEventActivity InteractionEventKind = "activity"
	// InteractionEventBuff records a viewer buff of an operator award.
	InteractionEventBuff InteractionEventKind = "buff"
)

// InteractionEvent is a persisted command fire or operator award grant.
type InteractionEvent struct {
	ID              string
	Kind            InteractionEventKind
	ContractID      string
	ViewerID        string
	SessionID       string
	CommandID       string
	CommandTrigger  string
	AwardID         string
	AwardName       string
	Points          int
	MessagePlatform string
	MessageID       string
	CreatedAt       time.Time
}

// AppendInteractionEventInput describes one append-only interaction event.
type AppendInteractionEventInput struct {
	ActorViewerID     string
	FeedHidden        bool
	Kind              InteractionEventKind
	ContractID        string
	ViewerID          string
	RecipientViewerID string
	ParentEventID     string
	CommandID         string
	CommandTrigger    string
	AwardID           string
	AwardName         string
	Points            int
	MessagePlatform   string
	MessageID         string
	Now               time.Time
}

// MessageRef identifies a source chat message by platform and connector id.
type MessageRef struct {
	Platform string
	ID       string
}

// GrantedAwardIDsForMessages returns unique award ids granted on each source
// message, oldest grant first. Messages with no award events are omitted.
func (s *Store) GrantedAwardIDsForMessages(refs []MessageRef) (map[MessageRef][]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	keys := make([]MessageRef, 0, len(refs))
	seen := make(map[MessageRef]struct{}, len(refs))
	for _, ref := range refs {
		ref.Platform = strings.TrimSpace(ref.Platform)
		ref.ID = strings.TrimSpace(ref.ID)
		if ref.Platform == "" || ref.ID == "" {
			continue
		}
		if _, ok := seen[ref]; ok {
			continue
		}
		seen[ref] = struct{}{}
		keys = append(keys, ref)
	}
	if len(keys) == 0 {
		return map[MessageRef][]string{}, nil
	}

	var b strings.Builder
	args := make([]any, 0, 1+len(keys)*2)
	b.WriteString(`SELECT message_platform, message_id, award_id, id
		FROM interaction_events
		WHERE kind = ? AND (`)
	args = append(args, string(InteractionEventAward))
	for i, ref := range keys {
		if i > 0 {
			b.WriteString(" OR ")
		}
		b.WriteString("(message_platform = ? AND message_id = ?)")
		args = append(args, ref.Platform, ref.ID)
	}
	b.WriteString(") ORDER BY created_at ASC, id ASC")

	rows, err := s.db.Query(b.String(), args...)
	if err != nil {
		return nil, errors.Errorf("list granted award ids: %w", err)
	}
	defer func() { _ = rows.Close() }()

	granted := make(map[MessageRef][]string, len(keys))
	seenIDs := make(map[MessageRef]map[string]struct{}, len(keys))
	for rows.Next() {
		var platform, messageID, awardID, eventID string
		if scanErr := rows.Scan(&platform, &messageID, &awardID, &eventID); scanErr != nil {
			return nil, errors.Errorf("scan granted award id: %w", scanErr)
		}
		awardID = strings.TrimSpace(awardID)
		if awardID == "" {
			continue
		}
		ref := MessageRef{Platform: platform, ID: messageID}
		if seenIDs[ref] == nil {
			seenIDs[ref] = make(map[string]struct{})
		}
		if _, ok := seenIDs[ref][awardID]; ok {
			continue
		}
		seenIDs[ref][awardID] = struct{}{}
		granted[ref] = append(granted[ref], awardID)
	}
	if err := rows.Err(); err != nil {
		return nil, errors.Errorf("iterate granted award ids: %w", err)
	}

	return granted, nil
}

// ViewerIDForIdentity returns the canonical viewer id for a platform identity when known.
func (s *Store) ViewerIDForIdentity(platform, userID string) (string, bool) {
	platform = strings.TrimSpace(platform)
	userID = strings.TrimSpace(userID)
	if platform == "" || userID == "" {
		return "", false
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	var viewerID string
	err := s.db.QueryRow(
		`SELECT viewer_id FROM viewer_identities WHERE platform = ? AND user_id = ?`,
		platform,
		userID,
	).Scan(&viewerID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false
	}
	if err != nil {
		return "", false
	}

	return viewerID, true
}

// AppendInteractionEvent inserts one interaction event under the store mutex.
func (s *Store) AppendInteractionEvent(input AppendInteractionEventInput) error {
	_, err := s.AppendInteractionEventResult(input)
	return err
}

// AppendInteractionEventResult appends an event and returns its complete
// post-commit progression outcome. Command facts and their unlocks share one
// transaction, so failed writes never produce a publishable result.
func (s *Store) AppendInteractionEventResult(input AppendInteractionEventInput) (ProgressionResultBundle, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if err := s.ensureOpenSessionLocked(input.Now); err != nil {
		return ProgressionResultBundle{}, errors.Errorf("ensure open session: %w", err)
	}

	tx, err := s.db.Begin()
	if err != nil {
		return ProgressionResultBundle{}, errors.Errorf("begin interaction event append: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	if err := s.appendInteractionEventLocked(tx, input); err != nil {
		return ProgressionResultBundle{}, err
	}
	var results []ProgressionEvaluationResult
	if input.Kind == InteractionEventCommand {
		result, err := s.evaluateProgressionLocked(tx, ProgressionEvaluationInput{ViewerID: strings.TrimSpace(input.ViewerID), CauseMetric: ProgressionMetricCommandCount, Now: input.Now})
		if err != nil {
			return ProgressionResultBundle{}, errors.Errorf("evaluate command progression: %w", err)
		}
		results = append(results, result)
	}
	if err := tx.Commit(); err != nil {
		return ProgressionResultBundle{}, errors.Errorf("commit interaction event append: %w", err)
	}
	return newProgressionResultBundle(results...), nil
}

// SetInteractionEventInsertHookForTest installs a test-only failure hook used
// to prove transaction rollback. Production callers must not use it.
func (s *Store) SetInteractionEventInsertHookForTest(hook func() error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.interactionEventInsertHook = hook
}

func (s *Store) appendInteractionEventLocked(q execQuerier, input AppendInteractionEventInput) error {
	now := input.Now
	if now.IsZero() {
		now = time.Now()
	}

	var viewerID any
	if strings.TrimSpace(input.ViewerID) != "" {
		viewerID = input.ViewerID
	}

	var contractID, commandID, commandTrigger, awardID, awardName, messagePlatform, messageID, recipientViewerID, parentEventID any
	if strings.TrimSpace(input.ContractID) != "" {
		contractID = strings.TrimSpace(input.ContractID)
	}
	points := input.Points

	switch input.Kind {
	case InteractionEventCommand:
		commandID = strings.TrimSpace(input.CommandID)
		commandTrigger = strings.TrimSpace(input.CommandTrigger)
		if commandID == "" || commandTrigger == "" {
			return errors.New("command id and trigger are required for command events")
		}
		awardID = nil
		awardName = nil
		messagePlatform = nil
		messageID = nil
		points = 0
	case InteractionEventAward:
		awardID = strings.TrimSpace(input.AwardID)
		if awardID == "" && contractID == nil {
			return errors.New("award id is required for award events")
		}
		awardName = strings.TrimSpace(input.AwardName)
		if awardName == "" {
			return ErrInvalidAwardName
		}
		commandTrigger = nil
		commandID = nil
		if strings.TrimSpace(input.MessagePlatform) != "" {
			messagePlatform = strings.TrimSpace(input.MessagePlatform)
		}
		if strings.TrimSpace(input.MessageID) != "" {
			messageID = strings.TrimSpace(input.MessageID)
		}
	case InteractionEventActivity:
		commandID = nil
		commandTrigger = nil
		awardID = nil
		awardName = nil
		messagePlatform = nil
		messageID = nil
		if points < 0 {
			return errors.New("activity points must be non-negative")
		}
	case InteractionEventBuff:
		commandID = nil
		commandTrigger = nil
		awardID = nil
		awardName = nil
		messagePlatform = nil
		messageID = nil
		recipient := strings.TrimSpace(input.RecipientViewerID)
		parent := strings.TrimSpace(input.ParentEventID)
		if recipient == "" || parent == "" {
			return errors.New("recipient and parent event are required for buff events")
		}
		if points < minCommandBuffPoints {
			return errors.New("buff points must be positive")
		}
		recipientViewerID = recipient
		parentEventID = parent
	default:
		return errors.Errorf("unsupported interaction event kind %q", input.Kind)
	}

	sessionID, err := s.openSessionLocked()
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return errors.New("open session is required for interaction events")
		}
		return errors.Errorf("lookup open session for interaction event: %w", err)
	}

	id := uuid.NewString()
	createdAt := formatInteractionEventTime(now)
	if s.interactionEventInsertHook != nil {
		if err := s.interactionEventInsertHook(); err != nil {
			return errors.Errorf("inject interaction event insert failure: %w", err)
		}
	}
	if _, err := q.Exec(
		`INSERT INTO interaction_events (
			id, kind, contract_id, viewer_id, session_id, command_id, command_trigger, award_id, reward_name, points,
			message_platform, message_id, recipient_viewer_id, parent_event_id, created_at, actor_viewer_id, feed_hidden
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		id,
		string(input.Kind),
		contractID,
		viewerID,
		sessionID,
		commandID,
		commandTrigger,
		awardID,
		awardName,
		points,
		messagePlatform,
		messageID,
		recipientViewerID,
		parentEventID,
		createdAt,
		input.ActorViewerID,
		boolInt(input.FeedHidden),
	); err != nil {
		return errors.Errorf("insert interaction event: %w", err)
	}

	return nil
}

func formatInteractionEventTime(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05.000000000Z")
}

// ListInteractionEventsByViewer returns events for one viewer ordered by created_at.
func (s *Store) ListInteractionEventsByViewer(viewerID string) ([]InteractionEvent, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	return s.listInteractionEventsLocked(`WHERE viewer_id = ?`, viewerID)
}

// CountInteractionEvents returns the total number of persisted interaction events.
func (s *Store) CountInteractionEvents() (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	var count int
	err := s.db.QueryRow(`SELECT COUNT(*) FROM interaction_events`).Scan(&count)
	if err != nil {
		return 0, errors.Errorf("count interaction events: %w", err)
	}

	return count, nil
}

func (s *Store) listInteractionEventsLocked(whereClause string, args ...any) ([]InteractionEvent, error) {
	query := `
		SELECT id, kind, contract_id, viewer_id, session_id, command_id, command_trigger, award_id, reward_name, points,
		       message_platform, message_id, created_at
		FROM interaction_events ` + whereClause + ` ORDER BY created_at`

	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, errors.Errorf("list interaction events: %w", err)
	}
	defer func() { _ = rows.Close() }()

	var events []InteractionEvent
	for rows.Next() {
		event, scanErr := scanInteractionEvent(rows)
		if scanErr != nil {
			return nil, scanErr
		}
		events = append(events, event)
	}
	if err := rows.Err(); err != nil {
		return nil, errors.Errorf("iterate interaction events: %w", err)
	}

	return events, nil
}

type interactionEventScanner interface {
	Scan(dest ...any) error
}

func scanInteractionEvent(row interactionEventScanner) (InteractionEvent, error) {
	var event InteractionEvent
	var contractID, viewerID, sessionID, commandID, commandTrigger, awardID, awardName, messagePlatform, messageID sql.NullString
	var createdAtRaw string
	if err := row.Scan(
		&event.ID,
		&event.Kind,
		&contractID,
		&viewerID,
		&sessionID,
		&commandID,
		&commandTrigger,
		&awardID,
		&awardName,
		&event.Points,
		&messagePlatform,
		&messageID,
		&createdAtRaw,
	); err != nil {
		return InteractionEvent{}, errors.Errorf("scan interaction event: %w", err)
	}

	if viewerID.Valid {
		event.ViewerID = viewerID.String
	}
	if sessionID.Valid {
		event.SessionID = sessionID.String
	}
	if contractID.Valid {
		event.ContractID = contractID.String
	}
	if commandTrigger.Valid {
		event.CommandTrigger = commandTrigger.String
	}
	if commandID.Valid {
		event.CommandID = commandID.String
	}
	if awardID.Valid {
		event.AwardID = awardID.String
	}
	if awardName.Valid {
		event.AwardName = awardName.String
	}
	if messagePlatform.Valid {
		event.MessagePlatform = messagePlatform.String
	}
	if messageID.Valid {
		event.MessageID = messageID.String
	}

	createdAt, err := parseTime(createdAtRaw)
	if err != nil {
		return InteractionEvent{}, err
	}
	event.CreatedAt = createdAt

	return event, nil
}

// QueryInteractionEventColumns returns interaction_events column names for tests.
func (s *Store) QueryInteractionEventColumns() ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	rows, err := s.db.Query(`PRAGMA table_info(interaction_events)`)
	if err != nil {
		return nil, errors.Errorf("query interaction_events schema: %w", err)
	}
	defer func() { _ = rows.Close() }()

	var columns []string
	for rows.Next() {
		var cid int
		var name, colType string
		var notNull, pk int
		var defaultValue any
		if err := rows.Scan(&cid, &name, &colType, &notNull, &defaultValue, &pk); err != nil {
			return nil, errors.Errorf("scan interaction_events schema row: %w", err)
		}
		columns = append(columns, name)
	}
	if err := rows.Err(); err != nil {
		return nil, errors.Errorf("iterate interaction_events schema: %w", err)
	}

	return columns, nil
}

func (s *Store) rewriteInteractionEventsLocked(tx *sql.Tx, fromID, intoID string) error {
	if _, err := tx.Exec(
		`UPDATE interaction_events SET viewer_id = ? WHERE viewer_id = ?`,
		intoID,
		fromID,
	); err != nil {
		return errors.Errorf("rewrite interaction events viewer_id: %w", err)
	}

	return nil
}
