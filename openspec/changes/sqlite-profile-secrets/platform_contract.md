## Launch and platform behavior

Desktop defaults to the user configuration directory. Headless defaults to the working directory. Both accept -data-dir or the transitional -config path. Desktop uses Keychain, Credential Manager or Secret Service under the current OS user. A locked or unavailable backend must leave other features available. Windows credential size errors are surfaced without truncating entries.

Headless secrets are outside the profile. Explicit slot=ENV bindings select static process credentials. A missing selected variable never falls through to the file. OAuth requires writable refresh-token storage. Credentials do not follow profile exports.

On Linux, use a private local session-bus connection with a deadline for authentication and each operation. Preserve the existing go-keyring collection and item attributes. If a prompt or unlock is required, return an unavailable status and allow retry after the user unlocks the collection. macOS and Windows continue using go-keyring. On macOS limit input to 2560 bytes before starting the system utility.

Validate every mutation by reading the slot back. An inconclusive read must keep the operation unconfirmed. YouTube-issued tokens bypass the profile transaction. If confirmation fails, keep the issued refresh token in memory and expose a save retry in the YouTube settings. A stale token source must not overwrite a newer rotation.
