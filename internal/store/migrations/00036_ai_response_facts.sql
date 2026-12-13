-- +goose Up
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

INSERT INTO achievement_revisions SELECT *, '', '', '', '' FROM old_revisions;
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

CREATE TABLE ai_response_facts (
    platform TEXT NOT NULL, message_id TEXT NOT NULL,
    viewer_id TEXT NOT NULL REFERENCES viewers(id),
    response_type TEXT NOT NULL CHECK(response_type IN ('keyword_reaction','character_reply')), character_id TEXT NOT NULL,
    image_id TEXT NOT NULL, rule_id TEXT NOT NULL,
    PRIMARY KEY(platform, message_id)
);
CREATE INDEX idx_ai_response_viewer ON ai_response_facts(viewer_id, character_id);

-- Before addressed-reply tracking a first-time caller could have only a
-- platform:user identity in the audit. Bind that stable identity without
-- synthesizing activity, XP or a stream session. Job IDs are local UUIDs.
CREATE TEMP TABLE missing_response_owners AS
WITH callers AS (
    SELECT id, created_at, updated_at, payload->>'$.name' AS name,
           payload->>'$.platform' AS platform, payload->>'$.viewer_id' AS source
    FROM ai_message_jobs
    WHERE state='dispatched' AND payload->>'$.kind'='character_reply'
), ranked AS (
    SELECT *, substr(source, length(platform)+2) AS user_id,
           row_number() OVER (PARTITION BY source ORDER BY created_at, id) AS position
    FROM callers
    WHERE platform<>'' AND substr(source,1,length(platform)+1)=platform||':'
      AND length(source)>length(platform)+1
)
SELECT * FROM ranked r WHERE position=1 AND NOT EXISTS (
    SELECT 1 FROM viewer_identities i WHERE i.platform=r.platform AND i.user_id=r.user_id
);
INSERT INTO viewers(id,last_seen_at,created_at)
SELECT id,updated_at,created_at FROM missing_response_owners;
INSERT INTO viewer_identities(platform,user_id,viewer_id,username,display_name,last_seen_at)
SELECT platform,user_id,id,COALESCE(name,''),COALESCE(name,''),updated_at FROM missing_response_owners;
DROP TABLE missing_response_owners;

-- The bounded audit retains the validated result for some older dispatches.
WITH RECURSIVE audit AS (
    SELECT id, payload, payload->>'$.platform' AS platform,
           payload->>'$.viewer_id' AS viewer, payload->>'$.kind' AS kind
    FROM ai_message_jobs WHERE state='dispatched'
      AND payload->>'$.kind' IN ('character_reply','keyword_reaction')
), owners(job, viewer) AS (
    SELECT id, COALESCE((SELECT viewer_id FROM viewer_identities i
        WHERE i.platform=a.platform AND a.viewer=i.platform||':'||i.user_id), viewer)
    FROM audit a
    UNION
    SELECT job, into_id FROM owners JOIN viewer_merges ON from_id=viewer
)
INSERT OR IGNORE INTO ai_response_facts
SELECT CASE WHEN COALESCE(payload->>'$.message_id','')='' THEN '' ELSE platform END,
       COALESCE(NULLIF(payload->>'$.message_id',''), a.id), v.id, kind,
       COALESCE(NULLIF(payload->>'$.prepared.character_id', ''), CASE WHEN kind='character_reply' THEN payload->>'$.target_id' END, ''),
       COALESCE(payload->>'$.prepared.image_id',''),
       CASE WHEN kind='keyword_reaction' THEN COALESCE(payload->>'$.prepared.rule_id',
           CASE WHEN json_type(payload,'$.keyword_candidates') IS NULL THEN payload->>'$.keyword.id' END,'') ELSE '' END
FROM audit a JOIN owners o ON o.job=a.id JOIN viewers v ON v.id=o.viewer AND v.hidden=0
ORDER BY a.id;

-- Durable addressed facts survive audit expiry but contain no image.
INSERT OR IGNORE INTO ai_response_facts
SELECT platform, message_id, viewer_id, 'character_reply', character_id, '', '' FROM character_reply_facts;

-- +goose Down
CREATE TEMP TABLE saved_unlocks AS SELECT * FROM viewer_achievement_unlocks;
DROP TABLE viewer_achievement_unlocks;
ALTER TABLE achievement_revisions RENAME TO old_revisions;
CREATE TABLE achievement_revisions (
    achievement_id TEXT NOT NULL REFERENCES achievement_definitions(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    metric TEXT NOT NULL CHECK (metric IN (
        'message_count', 'xp', 'award_count', 'command_count', 'session_count', 'contract_win_count', 'character_reply_count'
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
    PRIMARY KEY (achievement_id, revision),
    CHECK (
        (metric IN ('award_count', 'command_count') AND subject_id IS NOT NULL AND length(trim(subject_id)) > 0)
        OR (metric = 'character_reply_count' AND length(trim(subject_id)) > 0)
        OR (metric NOT IN ('award_count', 'command_count') AND subject_id IS NULL)
    )
);

INSERT INTO achievement_revisions SELECT achievement_id, revision, metric, subject_id, subject_label, target, repeatable, created_at, subject_ids FROM old_revisions;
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
DROP TABLE ai_response_facts;
