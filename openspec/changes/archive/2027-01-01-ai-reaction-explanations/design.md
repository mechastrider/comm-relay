## Context
Operators cannot identify the phrase that prompted a reaction.
## Goals
Keep matched ranges and chosen rule in private history and highlight only chosen matches in operator chat.
## Decisions
Capture UTF-16 offsets while matching so browser highlights survive emoji and punctuation. Preserve rule names with history and expose only selected ranges to local controls. The dock identifies its original words and the private history distinguishes candidates from selection.
## Non-Goals
No speech detection or pack migration.
