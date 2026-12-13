# Platform contract

Both packaged desktop and headless server use the existing HTTP server, embedded admin and local asset URLs. The achievement create/update payload and response carry optional `icon_asset`. `character_reply_count` accepts an empty subject or a stable character ID. A missing icon in an update preserves the existing value. An empty string explicitly removes it. No provider or credentials are required to author or preview a rule.
