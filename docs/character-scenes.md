# Authoring a portable episode

In an existing v2 pack, create `episodes/arrival.json`. Use the saved character ID as the cast key and one of that character's image IDs as the emotion. Replace the sample IDs with your own. The cast includes witnesses without lines.

```json
{
  "id": "arrival",
  "order": 0,
  "title": "Arrival",
  "description": "First flight",
  "context": "The crew has one hour of fuel left.",
  "streamer": "Captain",
  "viewers": "Flight crew",
  "scenes": [
    {
      "id": "arrival-check",
      "title": "Landing check",
      "context": "The landing lights are out.",
      "cast": {
        "pilot": "You have flown this route before.",
        "engineer": "The spare lamp is broken."
      },
      "cues": [
        {"id": "a1", "kind": "line", "character": "pilot", "image": "serious", "text": "Do you see the runway?"},
        {"id": "a2", "kind": "pause", "millis": 1500},
        {"id": "a3", "kind": "wait", "hint": "Display the map"},
        {"id": "a4", "kind": "streamer", "hint": "Ask for another pass", "text": "The captain requested another pass."}
      ]
    }
  ]
}
```

For a recording, add `"script_only": ["pilot"]` alongside the scene's `cast`. Each ID must occur once in the list and belong to that cast. The speaker plays scripted lines and cannot answer live questions during this scene. Omit the list to let all participants respond. Use the scene's `description` for private instructions shown before launch. The pack carries these fields, while episode discussion stays in memory for the current stream.

Keep IDs stable and unique across the library. Use letters, digits, underscores or hyphens, at most 96 characters. Scene and cue array order controls playback. Episode order starts at zero. Pauses take 1 to 3,600,000 milliseconds. Each scene accepts up to 500 cues. Keep lines within the profile's speech limits.

Preview with `comm-relay-server pack import DIRECTORY --section episodes --dry-run` while the application is closed. Review dependencies and conflicts. Remove the dry-run flag to apply. Generate missing takes in Scenes and export the episodes section again to include the resulting media. Preserve exported `audio` and `take` fields for unchanged lines. Leave these fields out for new lines.

Private cast notes travel with the pack and are sent to the configured model for the relevant character. The model may reveal details in its replies. Keep credentials and sensitive personal information out of scripts.
