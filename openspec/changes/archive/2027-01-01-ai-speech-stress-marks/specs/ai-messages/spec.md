## ADDED Requirements

### Requirement: AI speech stress marks
The shared prompt SHALL request plain Russian speech with ё where pronounced and expanded numbers and abbreviations. It SHALL instruct the model to preserve operator-supplied stress marks and exact viewer pronunciations without introducing stress marks itself. CommRelay SHALL preserve combining acute marks in returned speech. Stop-word matching SHALL ignore acute marks.

#### Scenario: Ordinary speech
- **WHEN** preparing a Russian reply such as "Принял. Проверю звено."
- **THEN** the model receives no instruction to disambiguate homographs by adding accents
- **AND** the prompt asks it to leave stress placement to the synthesizer by default

#### Scenario: Operator pronunciation
- **WHEN** the model returns "Ива́н, прове́рь ещё два звена." with stress marks on a name and a verb
- **THEN** review and synthesis retain both marks and ё
- **AND** the banner and recorded scene takes remain unchanged

#### Scenario: Recovery and isolation
- **WHEN** a stop word contains an added acute accent
- **THEN** the same denylist entry still matches and the word is never synthesized
