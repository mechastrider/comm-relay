# Publishing the CommRelay landing page

Preview the static page locally with `python3 -m http.server 8080 --directory site`. To produce files for a public host, run the following command at the repository root with Node 24. Substitute the actual public URL, including its subdirectory. The output directory must be new.

```sh
node scripts/package-site.mjs https://your-domain.example/comm-relay/ dist-landing
```

Upload the **contents** of the output directory. Packaging writes absolute canonical and social preview URLs into the HTML so crawlers can read them without JavaScript.

## GitHub Actions

Set the repository variable `LANDING_PUBLIC_URL` to the final HTTPS directory URL. The **Landing page** workflow packages and browser-tests the site on release tags matching `v*.*.*` and manual dispatch. The downloadable `comm-relay-site` artifact works with any static file host. Pull requests verify with a disposable URL when no public URL has been configured.

For automatic SFTP uploads configure repository variables `LANDING_SFTP_HOST`, `LANDING_SFTP_USER`, `LANDING_SFTP_DIRECTORY` (an existing absolute directory) and optionally `LANDING_SFTP_PORT` (default 22). Set the secrets `LANDING_SFTP_PRIVATE_KEY` and `LANDING_SFTP_KNOWN_HOSTS` in the `landing` environment. Use the host key verified with the provider. Uploads run after verification and transfer assets before replacing the entry page. With the host variable unset, the workflow leaves the verified artifact for manual upload.
