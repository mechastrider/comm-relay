## ADDED Requirements

### Requirement: Operator recovery for cooldown refusals

The service SHALL expose the end time of a personal or global cooldown refusal. Live and the messages dock SHALL show the reason and countdown and keep the skipped status after expiry. Operators MAY submit a recent refused speech or addressed reply through POST /api/ai-messages/force. The service SHALL bypass only the cooldown checks and admit at most one job per source.

#### Scenario: Operator workflow

- **WHEN** a viewer speech request is refused by the global interval
- **THEN** the dock identifies the interval, counts down and offers Speak now
- **AND** a successful operator submission reserves a single ordinary moderated job
