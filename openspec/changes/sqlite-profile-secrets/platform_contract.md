## Launch and platform behavior

Desktop defaults to the user configuration directory. Headless defaults to the working directory. Both accept -data-dir or the transitional -config path. Desktop uses Keychain, Credential Manager or Secret Service under the current OS user. A locked or unavailable backend must leave other features available. Windows credential size errors are surfaced without truncating entries.

Headless secrets are outside the profile. Explicit slot=ENV bindings select static process credentials. A missing selected variable never falls through to the file. OAuth requires writable refresh-token storage. Credentials do not follow profile exports.
