## MODIFIED Requirements

### Requirement: Command media filenames are stored assets only
`image_asset` and `sound_file` SHALL be empty or a generated overlay-asset filename already stored in the profile asset directory. The system MUST reject absolute paths, `..`, URLs, and names that fail the existing overlay asset name check.

#### Scenario: Path rejected
- **WHEN** create or update sets `image_asset` to `C:\\photos\\gg.png`
- **THEN** the request fails with HTTP 400 and a field error on `image_asset`
