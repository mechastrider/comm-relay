-- +goose Up
CREATE TABLE ai_call_traces (
 id INTEGER PRIMARY KEY,
 job_id TEXT NOT NULL REFERENCES ai_message_jobs(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL,
 payload TEXT NOT NULL
);
CREATE INDEX ai_call_traces_job ON ai_call_traces(job_id);
-- +goose Down
DROP TABLE ai_call_traces;
