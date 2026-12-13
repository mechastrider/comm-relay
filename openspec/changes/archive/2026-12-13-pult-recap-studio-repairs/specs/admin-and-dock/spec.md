## ADDED Requirements

### Requirement: Studio source controls and review feedback
The desktop Studio source rail SHALL animate when toggled unless reduced motion is requested. The essential copy control SHALL copy the selected source's active URL and provide manual recovery when copying fails. Empty Live reviews SHALL use neutral guidance without a raised notice or an invitation to select a missing record.

#### Scenario: Copy in a restricted webview
- **WHEN** a user copies the active source URL and clipboard access fails
- **THEN** the UI offers a selectable URL and does not announce a successful copy

#### Scenario: Empty review list
- **WHEN** the current filters yield no items
- **THEN** filters remain usable and the list shows its neutral empty state
