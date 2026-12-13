-- +goose Up
CREATE TABLE hidden_chat_accounts (platform TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY(platform,user_id));

-- +goose Down
DROP TABLE hidden_chat_accounts;
