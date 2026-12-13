-- +goose Up
CREATE TABLE stream_timer (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    session_id TEXT NOT NULL REFERENCES stream_sessions(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes % 5 = 0),
    started_at TEXT,
    deadline_at TEXT,
    CHECK ((started_at IS NOT NULL) = enabled AND (deadline_at IS NOT NULL) = enabled)
);

-- +goose Down
DROP TABLE stream_timer;
