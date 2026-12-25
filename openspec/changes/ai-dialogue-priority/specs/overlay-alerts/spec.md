## ADDED Requirements

### Requirement: Live player feedback
Registered OBS and enabled monitor players SHALL report AI audio progress by job identifier. The visible banner and follow-up window SHALL use independent clocks. A dialogue hold SHALL defer new sounds without interrupting visible speech.

#### Scenario: Voice ends before the banner
- **WHEN** a three-second dialogue window and a four-second banner hold start together
- **THEN** the window expires after three seconds and the banner remains for the fourth second

#### Scenario: Recovery and isolation
- **WHEN** a participating player disconnects or fails during a reply
- **THEN** release that player from the wait without replay, leave other players running and bound missing confirmations by a timeout
