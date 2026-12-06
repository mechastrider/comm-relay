## ADDED Requirements

### Requirement: Optional greeting encounter context
Each greeting reaction SHALL independently allow the operator to enable qualitative context from previous participating streams. The host SHALL receive only familiarity and return-after-break signals, alongside its configured greeting instruction. A greeting SHALL proceed if encounter history is unavailable.

#### Scenario: Familiar viewer returns after a break
- **WHEN** an opted-in greeting is admitted after three or more previous participating streams spanning at least fourteen days since the first and the viewer last participated at least fourteen days and two completed streams ago
- **THEN** the job captures regular familiarity and a return-after-break signal, excluding activity in the current stream
- **AND** the host may acknowledge one detail without referring to ranks, exact statistics or reasons for absence

#### Scenario: Private rehearsal
- **WHEN** an operator previews the draft greeting for a first encounter, regular viewer or return after a break
- **THEN** the selected host rehearses with synthetic viewer data and the draft instruction through private preview, respecting paid-provider confirmation
- **AND** the production queue, overlays and real viewer history are unaffected
