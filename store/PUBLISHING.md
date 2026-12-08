# Publishing pipeline

```
tick/tools/release.sh 0.2.0
   └─ bumps manifest.json, runs unit tests, commits "Release v0.2.0", tags v0.2.0, pushes
        └─ .github/workflows/publish.yml (on tag v*)
             tag == manifest version? → unit tests → package zip → upload to CWS → submit for review
             → GitHub release with the zip attached
```

Google still reviews every version. "Submit for review" means it goes live automatically once approved, typically within a few hours to a few days.

Other workflows:

- `ci.yml`: on every push to `main` and every PR touching `tick/`: unit tests, syntax check, packages the zip as a downloadable artifact.
- `pages.yml`: deploys `site/` (privacy policy, terms, support) to GitHub Pages when it changes.

## One-time setup

### 1. GitHub Pages (do this first; the store needs the privacy URL)

Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Then Actions → *Deploy site to GitHub Pages* → **Run workflow** (or merge to `main`). The site lands at `https://z-brenner.github.io/tick/`.

### 2. First upload is manual

The API can't create an item. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole): **New item** → upload `dist/tick-0.1.0.zip` → fill in the listing from `store/LISTING.md` → submit. Then note:

- **Item ID**: 32 characters, on the item's Package tab.
- **Publisher ID**: Dashboard → **Publisher → Settings**.

### 3. API credentials: service account (recommended)

1. [Google Cloud Console](https://console.cloud.google.com) → create a project (e.g. `tick-publishing`) → **APIs & Services → Library** → enable **Chrome Web Store API**.
2. **IAM & Admin → Service Accounts → Create**. No project roles needed.
3. Open it → **Keys → Add key → JSON**. A file downloads.
4. Developer Dashboard → **Account** section → add the service account's email. Only one service account per publisher.

Why not OAuth refresh tokens: if the OAuth consent screen is left in "Testing" mode, which is the default for personal projects, Google expires the refresh token after 7 days, and your release pipeline silently dies a week later. Service accounts don't have that failure mode. The script supports the refresh-token flow anyway (`CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`) if you'd rather use it. Set the consent screen to "In production" if you do.

### 4. GitHub environment

Repo → **Settings → Environments → New environment** → `chrome-web-store`:

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `CWS_PUBLISHER_ID` | from step 2 |
| Variable | `CWS_EXTENSION_ID` | from step 2 |
| Secret | `CWS_SERVICE_ACCOUNT_JSON` | the whole JSON key file's contents |

Optional: add yourself under **Required reviewers** so every publish waits for a click in the Actions tab. Also add a **Deployment branches and tags** rule allowing only `v*` tags and `main`, so a branch someone else pushes can't reach the secrets.

Then delete the downloaded JSON key from your machine.

### 5. Smoke test

Actions → *Publish to Chrome Web Store* → **Run workflow** with *Submit for review* unchecked. That uploads a draft only. It will fail with a version error if the manifest version isn't higher than what's in the store, which also proves auth works. To test auth alone locally:

```bash
CWS_PUBLISHER_ID=… CWS_EXTENSION_ID=… CWS_SERVICE_ACCOUNT_JSON="$(cat key.json)" node tick/tools/cws.mjs status
```

## Shipping an update

```bash
tick/tools/release.sh 0.1.1
```

Manual alternatives: bump `version` in `tick/extension/manifest.json`, then push a tag `v<version>`. Or use **Run workflow** from the Actions tab, which also offers *staged* publishing: after approval it waits for you to click Publish in the dashboard.

## Failure modes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Tag vX != manifest version` | Tagged without bumping the manifest | Use `release.sh`, or delete the tag, bump, and re-tag |
| Upload state `FAILED` | Version not higher than the last *uploaded* version (not just published), or a manifest error | Bump the version |
| `Token exchange failed … invalid_grant` | OAuth refresh token expired or revoked; or the service account isn't added in the dashboard | Re-add the SA email under Account, or regenerate the token |
| HTTP 403 on upload/publish | SA added to the wrong publisher, or the API isn't enabled in the Cloud project | Check Publisher → Settings and the API library |
| Publish fails after you changed visibility in the dashboard | API publishes with saved visibility; a visibility change needs one manual publish | Publish that version by hand once |
| Item stuck `PENDING_REVIEW` for days | Normal for host-permission extensions | Wait; the dashboard shows reviewer messages |
