-- +goose Up
ALTER TABLE achievement_revisions ADD COLUMN subject_ids TEXT
    CHECK (subject_ids IS NULL OR (
        metric = 'character_reply_count' AND subject_id IS NULL AND repeatable = 0
        AND json_type(subject_ids) = 'array' AND json_array_length(subject_ids) = target
    ));

-- +goose Down
-- Refuse to discard the meaning of existing fixed-list revisions.
CREATE TEMP TABLE check_fixed_lists (n INTEGER CHECK (n = 0));
INSERT INTO check_fixed_lists SELECT count(*) FROM achievement_revisions WHERE subject_ids IS NOT NULL;
DROP TABLE check_fixed_lists;
ALTER TABLE achievement_revisions DROP COLUMN subject_ids;
