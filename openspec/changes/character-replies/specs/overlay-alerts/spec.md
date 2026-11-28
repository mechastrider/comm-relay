## ADDED Requirements

### Requirement: Spoken reply identifies the viewer and the character
An approved character reply SHALL use the existing expiring AI alert path. The presentation SHALL identify the viewer, display the address and the named response, and play audio synthesized from the response. Only dispatched content may reach the audience.

#### Scenario: Deliver a reply
- **WHEN** a character reply completes both moderation stages and synthesis before expiry
- **THEN** one alert shows the exchange with the selected image and plays the reply once
