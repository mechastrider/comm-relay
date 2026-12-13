## MODIFIED Requirements

### Requirement: Stream session and stats day are independent periods
The system SHALL keep one open stream session, creating one on startup if necessary. Starting a session SHALL reset session counters and greeting eligibility while preserving daily and all-time totals. With `auto_start_stream` enabled (default), eligible chat activity SHALL start an untitled session when its local stats day is later than the open session’s start day. The stats day begins at `day_reset_hour` (0–23, default 6) in the operator’s local timezone.

#### Scenario: No eligible viewer input
- **WHEN** only the clock advances, settings are saved, or bot, AI, service, hidden or unidentified messages arrive
- **THEN** the current session continues


#### Scenario: New stream
- **WHEN** the operator confirms a new stream
- **THEN** session `message_count` and `xp` for every viewer start at 0 and all-time plus day totals stay unchanged

#### Scenario: Overnight session before reset hour
- **WHEN** `day_reset_hour` is 6 and a session runs from 22:00 to 02:00 local time
- **THEN** those messages share one stats day and one session

#### Scenario: New stream greeting period
- **WHEN** the operator starts a new stream and a known viewer sends an ordinary message
- **THEN** the message is first in the new session even when the viewer has current-day activity

#### Scenario: Restart mid-session
- **WHEN** the process restarts after a viewer's first ordinary session message
- **THEN** a later message in the same session is not treated as first in session

#### Scenario: First viewer activity after a quiet weekend
- **WHEN** an eligible message arrives several stats days after the open session began
- **THEN** exactly one session starts and the triggering activity belongs to it
- **AND** subsequent activity on that stats day reuses it

#### Scenario: Automatic start disabled
- **WHEN** a viewer sends a message on a later stats day with automatic starts disabled
- **THEN** the current session continues until the operator starts another stream
