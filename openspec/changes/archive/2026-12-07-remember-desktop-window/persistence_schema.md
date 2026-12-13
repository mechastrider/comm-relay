## Local state

The existing profile_settings table accepts an optional desktop_window section with platform, signed x/y, width/height and maximized. Missing geometry uses startup defaults. Changes use the existing transactional profile store. Window geometry belongs to the local profile and is outside portable content.
