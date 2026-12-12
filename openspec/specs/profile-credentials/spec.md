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

### Requirement: Confirmed credential changes
Credential replacement SHALL require matching readback, and deletion SHALL require confirmed absence. Linux desktop operations MUST use a bounded noninteractive Secret Service connection.

#### Scenario: OAuth storage is unavailable during rotation
- **WHEN** YouTube has returned a new refresh token and the credential store cannot confirm it
- **THEN** CommRelay retains the rotation in memory, exposes retry in connection settings and requires reconnection if the unsaved token is lost at shutdown

### Requirement: Credential fields disable autofill
The admin SHALL disable browser autocomplete for API keys, the YouTube client secret, and the proxy password.

#### Scenario: Operator enters a secret
- **WHEN** the operator focuses or edits a credential field
- **THEN** the field requests no browser autocomplete and masks the entered value

### Requirement: Saved credentials have an explicit replacement mode
The desktop credential controls SHALL show the credential name, saved status, and labeled replace and delete icon buttons with tooltips when storage reports a ready credential.

#### Scenario: Operator replaces a saved credential
- **WHEN** the operator selects Replace
- **THEN** an empty masked field with a replacement label receives focus
- **AND** cancelling discards the draft and returns to the saved summary without writing a credential
- **AND** confirmed replacement returns to the saved summary

#### Scenario: No credential is stored
- **WHEN** the credential is missing
- **THEN** the operator can enter a new value directly

#### Scenario: Operator needs help connecting an API key
- **WHEN** the operator hovers or focuses the help icon next to a provider credential
- **THEN** the field shows the setup guidance in a tooltip
- **AND** activating the icon toggles the same guidance inline

### Requirement: Credential entry follows endpoint save
The operator SHALL be able to enter or bind a provider credential only for the saved endpoint.

#### Scenario: Operator edits the endpoint
- **WHEN** the endpoint differs from the saved address
- **THEN** the form explains that the endpoint must be saved and withholds credential actions
- **AND** after saving, the credential status and available actions refresh without navigation.
