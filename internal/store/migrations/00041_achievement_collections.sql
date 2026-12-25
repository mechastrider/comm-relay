-- +goose Up
CREATE TEMP TABLE saved_unlocks AS SELECT * FROM viewer_achievement_unlocks;
DROP TABLE viewer_achievement_unlocks;
ALTER TABLE achievement_revisions RENAME TO old_revisions;
CREATE TABLE achievement_revisions (
    achievement_id TEXT NOT NULL REFERENCES achievement_definitions(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    metric TEXT NOT NULL CHECK (metric IN (
        'message_count', 'xp', 'award_count', 'command_count', 'session_count', 'contract_win_count', 'character_reply_count', 'ai_response_count', 'achievement_all'
    )),
    subject_id TEXT NULL,
    subject_label TEXT NOT NULL DEFAULT '',
    target INTEGER NOT NULL CHECK (target BETWEEN 1 AND 1000000000),
    repeatable INTEGER NOT NULL DEFAULT 0 CHECK (repeatable IN (0, 1)),
    created_at TEXT NOT NULL,
    subject_ids TEXT
    CHECK (subject_ids IS NULL OR (
        metric IN ('character_reply_count','achievement_all') AND subject_id IS NULL AND repeatable = 0
        AND json_type(subject_ids) = 'array' AND json_array_length(subject_ids) = target
    )),
    response_type TEXT NOT NULL DEFAULT '' CHECK (response_type IN ('','keyword_reaction','character_reply')),
    character_id TEXT NOT NULL DEFAULT '',
    image_id TEXT NOT NULL DEFAULT '',
    rule_id TEXT NOT NULL DEFAULT '',
    CHECK (metric='ai_response_count' OR (response_type='' AND character_id='' AND image_id='' AND rule_id='')),
    CHECK (image_id='' OR character_id<>''),
    CHECK (rule_id='' OR response_type<>'character_reply'),
    CHECK (metric <> 'achievement_all' OR subject_ids IS NOT NULL),
    PRIMARY KEY (achievement_id, revision),
    CHECK (
        (metric IN ('award_count', 'command_count') AND subject_id IS NOT NULL AND length(trim(subject_id)) > 0)
        OR (metric = 'character_reply_count' AND length(trim(subject_id)) > 0)
        OR (metric NOT IN ('award_count', 'command_count') AND subject_id IS NULL)
    )
);

INSERT INTO achievement_revisions SELECT * FROM old_revisions;
DROP TABLE old_revisions;
CREATE TABLE viewer_achievement_unlocks (
    id TEXT NOT NULL PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id),
    achievement_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    occurrence INTEGER NOT NULL CHECK (occurrence > 0),
    progress_value INTEGER NOT NULL CHECK (progress_value >= 0),
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    backfilled INTEGER NOT NULL DEFAULT 0 CHECK (backfilled IN (0, 1)),
    unlocked_at TEXT NOT NULL,
    session_id TEXT NULL REFERENCES stream_sessions(id),
    UNIQUE (viewer_id, achievement_id, revision, occurrence),
    FOREIGN KEY (achievement_id, revision) REFERENCES achievement_revisions(achievement_id, revision)
);

CREATE INDEX idx_viewer_achievement_unlocks_history
ON viewer_achievement_unlocks(viewer_id, unlocked_at DESC, id DESC);
CREATE INDEX idx_viewer_achievement_unlocks_reconciliation
ON viewer_achievement_unlocks(achievement_id, revision, viewer_id);

CREATE INDEX idx_viewer_achievement_unlocks_session_unlocked ON viewer_achievement_unlocks(session_id, unlocked_at DESC, id DESC);
INSERT INTO viewer_achievement_unlocks SELECT * FROM saved_unlocks;
DROP TABLE saved_unlocks;

-- +goose Down
-- Refuse downgrade while any revision requires collection support.
CREATE TEMP TABLE saved_unlocks AS SELECT * FROM viewer_achievement_unlocks;
DROP TABLE viewer_achievement_unlocks;
ALTER TABLE achievement_revisions RENAME TO old_revisions;
CREATE TABLE achievement_revisions (
    achievement_id TEXT NOT NULL REFERENCES achievement_definitions(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    metric TEXT NOT NULL CHECK (metric IN (
        'message_count', 'xp', 'award_count', 'command_count', 'session_count', 'contract_win_count', 'character_reply_count', 'ai_response_count'
    )),
    subject_id TEXT NULL,
    subject_label TEXT NOT NULL DEFAULT '',
    target INTEGER NOT NULL CHECK (target BETWEEN 1 AND 1000000000),
    repeatable INTEGER NOT NULL DEFAULT 0 CHECK (repeatable IN (0, 1)),
    created_at TEXT NOT NULL,
    subject_ids TEXT
    CHECK (subject_ids IS NULL OR (
        metric = 'character_reply_count' AND subject_id IS NULL AND repeatable = 0
        AND json_type(subject_ids) = 'array' AND json_array_length(subject_ids) = target
    )),
    response_type TEXT NOT NULL DEFAULT '' CHECK (response_type IN ('','keyword_reaction','character_reply')),
    character_id TEXT NOT NULL DEFAULT '',
    image_id TEXT NOT NULL DEFAULT '',
    rule_id TEXT NOT NULL DEFAULT '',
    CHECK (metric='ai_response_count' OR (response_type='' AND character_id='' AND image_id='' AND rule_id='')),
    CHECK (image_id='' OR character_id<>''),
    CHECK (rule_id='' OR response_type<>'character_reply'),
    PRIMARY KEY (achievement_id, revision),
    CHECK (
        (metric IN ('award_count', 'command_count') AND subject_id IS NOT NULL AND length(trim(subject_id)) > 0)
        OR (metric = 'character_reply_count' AND length(trim(subject_id)) > 0)
        OR (metric NOT IN ('award_count', 'command_count') AND subject_id IS NULL)
    )
);

INSERT INTO achievement_revisions SELECT * FROM old_revisions;
DROP TABLE old_revisions;
CREATE TABLE viewer_achievement_unlocks (
    id TEXT NOT NULL PRIMARY KEY,
    viewer_id TEXT NOT NULL REFERENCES viewers(id),
    achievement_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    occurrence INTEGER NOT NULL CHECK (occurrence > 0),
    progress_value INTEGER NOT NULL CHECK (progress_value >= 0),
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    backfilled INTEGER NOT NULL DEFAULT 0 CHECK (backfilled IN (0, 1)),
    unlocked_at TEXT NOT NULL,
    session_id TEXT NULL REFERENCES stream_sessions(id),
    UNIQUE (viewer_id, achievement_id, revision, occurrence),
    FOREIGN KEY (achievement_id, revision) REFERENCES achievement_revisions(achievement_id, revision)
);

CREATE INDEX idx_viewer_achievement_unlocks_history
ON viewer_achievement_unlocks(viewer_id, unlocked_at DESC, id DESC);
CREATE INDEX idx_viewer_achievement_unlocks_reconciliation
ON viewer_achievement_unlocks(achievement_id, revision, viewer_id);

CREATE INDEX idx_viewer_achievement_unlocks_session_unlocked ON viewer_achievement_unlocks(session_id, unlocked_at DESC, id DESC);
INSERT INTO viewer_achievement_unlocks SELECT * FROM saved_unlocks;
DROP TABLE saved_unlocks;
