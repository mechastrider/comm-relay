## ADDED Requirements

### Requirement: Fireworks and frost have independent audio levels
The effects source SHALL play a launch whistle and one pop per visible firework burst and a short crackle for frost. Studio SHALL preview levels from 0 to 100 and include the selected levels in the OBS source URL.

#### Scenario: Mute frost
- **WHEN** frost volume is zero and fireworks volume is positive
- **THEN** both animations remain visible and only fireworks plays audio

#### Scenario: Rehearse successive bursts
- **WHEN** the operator plays fireworks in Studio
- **THEN** each pop begins on the first frame showing that burst's sparks, using the same timing as the OBS source
- **AND** Studio indicates playback, mute or unavailable audio based on the preview audio context
