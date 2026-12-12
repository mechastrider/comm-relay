## ADDED Requirements

### Requirement: Contract completion identifies the objective
The protected award card SHALL show the contract title, winner, original objective and XP once for either payout mode.

#### Scenario: Publish after settlement
- **WHEN** the operator confirms the winner for a contract
- **THEN** the award frame carries the contract id, title and objective alongside the captured media and points

### Requirement: Studio rehearses a catalog achievement
Studio SHALL present the selected achievement with its real name, icon and progression sound in the isolated alert preview.

#### Scenario: Replay a catalog entry
- **WHEN** the operator selects an achievement and replays the sample
- **THEN** the preview renders the selected entry without publishing a live alert or recording an unlock

## MODIFIED Requirements

### Requirement: Alert layout follows the catalog item
The alert client SHALL apply `layout` `card` as compact content, `banner` as a wide strip using available width, and `fullscreen` as a splash using the Browser Source rectangle. The page background MUST remain transparent outside preview. Unknown layout values SHALL use `fullscreen`.

#### Scenario: Banner command
- **WHEN** a `!gg` alert arrives with `layout` `banner`
- **THEN** the visible splash uses a wide banner composition rather than the compact card

#### Scenario: Compare Studio alert samples
- **WHEN** the operator switches between the built-in achievement and character reply samples
- **THEN** achievement and separate level samples use the saved progression layout, just like catalog achievements. The character reply uses its own banner layout

### Requirement: Show individual achievement artwork
Live and isolated preview progression cards SHALL display achievement icons in the main portrait area and keep names in the text area. A missing icon SHALL use the shared progression emblem.

#### Scenario: Combined unlocks
- **WHEN** two accomplishments with different artwork share one progression alert
- **THEN** both icons share the portrait area in the same order as their names

#### Scenario: Achievement frame in live alerts and previews
- **WHEN** a progression splash includes one or more visible achievements
- **THEN** a single gold frame surrounds the splash and its inner glow pulses smoothly for the entire display duration
- **AND** under reduced motion the frame glows steadily
- **AND** a level-only splash has no achievement frame

### Requirement: Alert overlay renders progression recognition
`/overlay/alert` SHALL consume `viewer_progression` frames as one aggregated splash. The splash SHALL identify the viewer and show every included achievement plus the new title when present, using localized text nodes, achievement artwork or the new level badge for level-only cards, a stable fallback emblem, active alert theme, shared progression layout, sound, volume, and duration. It MUST remain readable without media and MUST use static emphasis under reduced motion.

#### Scenario: Combined unlock card
- **WHEN** a frame contains a new Veteran title and two achievements
- **THEN** one splash identifies the viewer, title, and both achievements without creating three queued cards

#### Scenario: Level only
- **WHEN** a frame contains a level transition and no achievements
- **THEN** the splash renders the new rank emblem in the portrait area even if the viewer has an avatar, using the shared shield fallback for missing or unknown emblems
