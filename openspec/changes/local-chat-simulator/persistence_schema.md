## Local state

The simulator uses the existing locked profile format in a dedicated chat-simulator child directory. Existing production retention applies: session history, viewer identities, XP and awards survive restart, while recent dock lines are a bounded in-memory feed. No new table, migration or content-pack section is needed. Operators can use existing pack import to supply commands and awards. The launch flag and simulated viewer activity are local to the instance.
