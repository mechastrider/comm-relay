# Publishing the CommRelay landing page

Preview the static page locally with `python3 -m http.server 8080 --directory site`. To produce files for a public host, run the following command at the repository root with Node 24. Substitute the actual public URL, including its subdirectory. The output directory must be new.

```sh
node scripts/package-site.mjs https://your-domain.example/comm-relay/ dist-landing
```

Upload the **contents** of the output directory. Packaging writes absolute canonical and social preview URLs into the HTML so crawlers can read them without JavaScript.

## GitHub Actions

Set `LANDING_PUBLIC_URL` to the final HTTPS directory URL in the repository Actions variables or secrets. The variable takes precedence. Manual and release runs also accept the repository secret. The **Landing page** workflow packages and browser-tests the site on release tags matching `v*.*.*` and manual dispatch. The downloadable `comm-relay-site` artifact works with any static file host. Pull requests verify with a disposable URL when the repository variable is absent.

After verification, release tags and manual runs synchronize the downloaded artifact to the file host using `SamKirkland/FTP-Deploy-Action`. A pull request only verifies and packages the page. To publish manually, open **Actions → Landing page → Run workflow**.

Configure these Actions settings in the CommRelay repository. The upload job can also read secrets from the `landing` environment.

| Setting | Location | Value |
| --- | --- | --- |
| `FTP_SERVER` | Variable or secret | FTP hostname |
| `FTP_USERNAME` | Variable or secret | FTP account name |
| `FTP_PASSWORD` | Secret | FTP account password |
| `FTP_PROTOCOL` | Variable | Defaults to `ftp`. Use `ftps` or `ftps-legacy` according to the host configuration. |
| `FTP_PORT` | Variable | Defaults to `21` |
| `FTP_REMOTE_DIR` | Variable | Directory served at `LANDING_PUBLIC_URL`, e.g. `comm-relay/`. Defaults to the FTP account root (`/`). |

When sharing a host with Copycat, set the remote directory to the directory dedicated to CommRelay before the first upload. The action tracks this site's synchronized files in `.comm-relay-ftp-sync-state.json` there. After publishing, open the public URL and check that its images and social preview resolve under the intended path.
