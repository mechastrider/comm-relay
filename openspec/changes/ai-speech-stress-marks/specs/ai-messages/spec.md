## ADDED Requirements

### Requirement: AI speech stress marks
The system SHALL request plain Russian speech with ё where pronounced and expanded numbers and abbreviations. It SHALL remove combining acute marks (U+0301) after Russian letters in newly generated speech before review and synthesis, except within an exact operator-supplied viewer pronunciation. Stop-word matching SHALL ignore acute marks.

#### Scenario: Model adds stress to ordinary words
- **WHEN** the model returns "Приня́л. Проверю́ звено́." for speech
- **THEN** review and synthesis use "Принял. Проверю звено." without changing the banner or recorded cues

#### Scenario: Operator pronunciation
- **WHEN** the operator specifies "Семёнов Ива́н" and the model returns "Семёнов Ива́н, вперёд!"
- **THEN** speech retains the exact pronunciation and both occurrences of ё

#### Scenario: Recovery and isolation
- **WHEN** a stop word contains an added acute accent
- **THEN** the same denylist entry still matches and the word is never synthesized
