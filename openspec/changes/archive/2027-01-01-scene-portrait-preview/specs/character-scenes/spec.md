## ADDED Requirements

### Requirement: Script portrait selection
The editor SHALL preview spoken cue portraits and support enlargement and keyboard selection from a searchable gallery.
#### Scenario: Select a new emotion
- **WHEN** an author searches by description or ID
- **THEN** show matching images, current selection, delivery and recording compatibility when known
- **AND** selection updates the draft and row thumbnail without paid work or public playback
#### Scenario: Missing artwork
- **WHEN** a portrait cannot load
- **THEN** show a placeholder and allow the author to select a replacement
