# The Ombrine Library

Reviewed apps and games for the [Ombrine](https://ombrine.org)
browser, published at <https://apps.ombrine.org>.

Most library apps are offline: once added, they work without a
connection, can't use the network, and keep their data on the device,
apart from websites and from each other. An online app reaches only
the servers named in its `app.json`, which you approve when you add
it, and remembers only its settings. See
[How to add apps](https://apps.ombrine.org/use/).

## Layout

- `apps/<slug>/` holds one app:
  - `app.json`: name, release number, category (`creative`,
    `productivity` or `games`), publisher and a one-line description;
    optional `kind` (`offline` or `online`) and, for online apps,
    `servers` (1 to 8 exact `https://` or `wss://` origins);
  - `icon.png`: a 32 x 32 pixel icon, shown for the app once added;
  - `listing.jpg` (optional): a larger square icon of 32 to 128 pixels,
    at most 4 KiB, for the library and the website (without it,
    `icon.png` is shown doubled);
  - `files/`: the app itself, starting at `files/index.html`. File names
    use only `A-Z a-z 0-9 . _ - /`.
- `catalog/` holds the signed catalogue (`catalog.json`,
  `catalog.json.sig`, `trust.json`) and the packages it lists, named by
  their SHA-256. It is served at `https://apps.ombrine.org/catalog/`.
- `tools/mksite` builds the website from `apps/` and `catalog/`. It
  verifies the catalogue signature first, re-encodes icons and escapes all
  text; the site runs no scripts.

## Submitting an app

Open a pull request that adds `apps/<slug>/`. An app is reviewed like
code, and must:

- work offline, with no network requests and no remote scripts, styles
  or fonts; or, if `"kind": "online"`, talk only to the listed servers
  and keep only settings;
- be your own work, or carry its licence and notices in `files/`;
- be licensed under the Apache License 2.0 (or say otherwise in its
  files), like the rest of this repository.

Merging a pull request publishes its source on the website, not the app:
an app reaches browsers only with the next signed catalogue.

## Publishing a catalogue

The catalogue is signed on the owner's machine with Ombrine's release
keystore, and each app package with a key derived from the library's app
seed. No pull request, build or account can trigger a signature. From an
Ombrine checkout (`github.com/ombrine/ombrine`):

```sh
# once: go run ./cmd/appcatalog seed -out ombrine-app-seed.key
scripts/release.sh sign-catalog -keystore ombrine-release.p12 \
    -apps ../apps/apps -seed ombrine-app-seed.key \
    -prev ../apps/catalog/catalog.json \
    -out catalog-N -base https://apps.ombrine.org/catalog/ -sequence N
```

Leave out `-prev` the first time. Then replace the files in `catalog/`
with those of `catalog-N` and push.
Raise an app's `release` in `app.json` whenever its files, name or icon
change. A catalogue is valid for 90 days: sign and push a new one, with a
higher sequence, before it expires.

## Licence

Apache License 2.0; see [LICENSE](LICENSE).
