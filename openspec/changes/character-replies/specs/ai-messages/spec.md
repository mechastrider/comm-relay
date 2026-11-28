## ADDED Requirements

### Requirement: Direct character replies
An enabled exact character command SHALL generate one moderated answer from its bound character. The alert SHALL identify the viewer, address and character response, and synthesize only the response. Viewer speech through !m SHALL retain its meaning-preserving behavior.

#### Scenario: Address a character
- **WHEN** a viewer addresses a configured character
- **THEN** preparation uses that character and the current message, and selects approved artwork
- **AND** both input and output pass moderation before speech synthesis
