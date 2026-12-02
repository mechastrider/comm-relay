## ADDED Requirements

### Requirement: Persistent character artwork and command bindings
Each character SHALL have a stable ID, voice, role and ordered image variations. The first image is the default. A character command SHALL bind a unique trigger to a character ID. Legacy command image bindings with resolvable media SHALL retain their artwork, fit, sizing, volume and layout on upgrade.

#### Scenario: Renaming a character
- **WHEN** the operator changes the display name of a character with a configured command
- **THEN** the binding continues to address the same character ID
