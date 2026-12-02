## Data and migration

Migration 28 adds profile_settings, profile_characters, profile_character_images, profile_character_commands and provider_key_bindings. Child records retain their operator order. The existing Goose chain and media directory remain in place.

Stored settings rows mark completed initialization. On first import decode v0.6.2 settings with the historical missing-field defaults, retain the effective YouTube mode, omit old credentials and ignore experimental AI sections. Commit settings before archiving the untouched input with a collision-free name. A retry preserves committed settings. A corrupt input blocks first import. An empty profile uses current defaults.
