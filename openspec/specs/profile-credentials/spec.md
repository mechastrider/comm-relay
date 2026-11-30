# Profile credentials

## Purpose

Defines local profile import and credential ownership.

## Requirements

### Requirement: Explicit credential ownership
Desktop SHALL keep secrets in the user system store scoped by profile. Headless SHALL resolve a credential from its configured source. A provider key SHALL require an endpoint binding.

#### Scenario: Endpoint edited
- **WHEN** a provider endpoint changes
- **THEN** requests to the new endpoint require an explicit binding before sending a key

#### Scenario: Selected environment credential is absent
- **WHEN** the selected static credential environment variable is missing
- **THEN** the provider remains unavailable even if a credential file exists

### Requirement: Release profile import
First startup SHALL import v0.6.2 non-secret settings, retain the original file for manual recovery, and initialize clean installations without config.json.

#### Scenario: Experimental characters exist in input
- **WHEN** a legacy file includes an experimental character catalog
- **THEN** the catalog remains in the archived input and is excluded from automatic import
