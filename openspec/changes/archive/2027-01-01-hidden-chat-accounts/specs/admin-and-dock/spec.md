## ADDED Requirements

### Requirement: Platform account chat visibility

The operator SHALL be able to hide or restore a single platform identity from the linked accounts in Audience viewer details, Live or the OBS messages dock. Hidden messages SHALL be available through an explicit operator filter only and SHALL bypass public message delivery, commands, greetings and viewer activity processing. Changes apply to subsequent messages. Each linked account in Audience SHALL display its current chat visibility with an icon and text beside its action.

#### Scenario: Operator workflow

- **WHEN** the operator hides a VK account and that account sends a command
- **THEN** the hidden line appears only when the operator chooses Including hidden messages in the message visibility filter
- **AND** no command, XP, cooldown, or public message is produced
