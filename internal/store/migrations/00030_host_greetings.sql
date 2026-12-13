-- +goose Up
CREATE TABLE host_greetings (
    viewer_id TEXT NOT NULL REFERENCES viewers(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES stream_sessions(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL UNIQUE,
    dispatched INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (viewer_id, session_id)
);
-- +goose StatementBegin
CREATE TRIGGER release_host_greeting AFTER UPDATE OF state ON ai_message_jobs
WHEN NEW.state IN ('failed','expired','canceled','rejected')
BEGIN
    DELETE FROM host_greetings WHERE job_id = NEW.id AND dispatched = 0;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER dispatch_host_greeting BEFORE UPDATE OF state ON ai_message_jobs
WHEN NEW.state = 'dispatched'
BEGIN
    UPDATE host_greetings SET dispatched = 1 WHERE job_id = NEW.id;
END;
-- +goose StatementEnd
-- +goose Down
DROP TRIGGER dispatch_host_greeting;
DROP TRIGGER release_host_greeting;
DROP TABLE host_greetings;
