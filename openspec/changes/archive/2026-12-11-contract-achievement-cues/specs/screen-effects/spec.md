## ADDED Requirements

### Requirement: Fireworks and frost have independent audio levels
The effects source SHALL play a whistle and first burst for fireworks and a short crackle for frost. Studio SHALL preview levels from 0 to 100 and include the selected levels in the OBS source URL.

#### Scenario: Mute frost
- **WHEN** frost volume is zero and fireworks volume is positive
- **THEN** both animations remain visible and only fireworks plays audio
