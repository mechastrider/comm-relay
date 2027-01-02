## Context
Viewer speech can break a live conversation.
## Goals
Reserve one parallel generation slot and one waiting place for accepted streamer addresses. Finish active playback, defer lower priority speech through preparation and the follow-up window.
## Decisions
One ordinary worker and one streamer worker share provider backoff. Only a recognized accepted request holds lower speech. Wait for participating player acknowledgements, with measured duration when no player registers. Extend queued direct viewer lifetimes by at most five minutes. Never replay on reconnect. The viewer finishes first and the host reply takes the next speech slot, followed by a three-second window measured from audio end.
## Non-Goals
No speech detection or pack migration.
