## ADDED Requirements

### Requirement: Address a character using a bound exact token
An explicitly enabled character binding SHALL match a case-insensitive leading bang token and take the remaining text as its payload. It SHALL use AI admission and moderation, sharing the viewer cooldown, capacity and asynchronous status used for viewer speech. Empty text MUST NOT trigger a provider call.

#### Scenario: Viewer addresses a named character
- **WHEN** a viewer writes `!jake threat left` and the enabled jake binding names a character
- **THEN** the service reserves one character_reply job for that character and original viewer
