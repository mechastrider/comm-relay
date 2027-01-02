## ADDED Requirements

### Requirement: AI dialogue priority
The system SHALL reserve one parallel generation slot and one waiting place for accepted streamer addresses. Finish active playback, defer lower priority speech through preparation and the follow-up window.

#### Scenario: Live stream
- **WHEN** a streamer speaks through the external API while a viewer reply plays
- **THEN** the viewer finishes first and the host reply takes the next speech slot, followed by a three-second window measured from audio end

#### Scenario: Recovery and isolation
- **WHEN** a participating player disconnects or fails during a reply
- **THEN** release that player without replay, preserve other players and time out missing confirmations

#### Scenario: Local operator preferences
- **WHEN** the operator configures moderation and dialogue
- **THEN** settings search indexes both sections and v1 character export excludes both settings objects
