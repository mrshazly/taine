# WFH WOUNDS backup — 2026-12-25 (no data)

Fresh backup of the Firebase project **WFH WOUNDS** (`wfh-wounds`), taken
2026-12-25 with the project owner's approval.

## What this is

Configuration and code only. This repository is public, so this backup
deliberately contains **no data**:

- No Firestore documents (no patient or wound records)
- No Firebase Auth users or password hashes
- No Cloud Storage files
- No secrets, service-account keys, tokens, or `.env` files

## Contents

| Path | Source |
| --- | --- |
| `project.json` | Live project metadata at backup time (apps, Firestore, Hosting, Auth providers) |
| `firebase.json`, `.firebaserc` | Repository `main` |
| `firestore.rules` | **Deployed** rules, fetched from the live `cloud.firestore` release (updated 2026-12-23T17:12:18Z) |
| `firestore.indexes.json` | Live indexes — none defined |
| `storage.rules` | Repository version (no Storage bucket or deployed storage rules release was found) |
| `hosting-wfh-wounds/` | Live files served by https://wfh-wounds.web.app at backup time |
| `hosting-carebridge-demo/index.html` | Live file served by https://carebridge-demo.web.app at backup time |
| `functions/` | Repository source (no Cloud Functions were deployed at backup time) |
| `SHA256SUMS` | SHA-256 hash of every file in this backup |

## Provenance

- Repository `main` at backup time: `3be6d5de9a68b5571658fca1d6956d0f24020a2e`
- The live Hosting files and deployed Firestore rules match branch
  `ui/mobile-navigation-footer-fix` at
  `b2c52ef915c416a05c0be07649bbf4654d7bb4bc`, which is ahead of `main`.
  In other words, what is live is newer than `main`.

## Project state at backup time

- Firestore: `(default)` database, `me-central2`, native mode, no composite indexes
- Point-in-time recovery: **disabled**; delete protection: **disabled**
- Hosting sites: `wfh-wounds.web.app`, `carebridge-demo.web.app`
- Cloud Functions: none deployed
- Cloud Storage: no buckets listed
- Auth: email/password enabled

## Restore notes (config/code)

1. Copy `firebase.json`, `.firebaserc`, `firestore.rules`,
   `firestore.indexes.json`, and `storage.rules` to the project root.
2. Deploy rules/indexes with `firebase deploy --only firestore,storage`.
3. Copy `hosting-wfh-wounds/` into the hosting public directory and deploy
   with `firebase deploy --only hosting`.
4. Data is **not** in this backup and cannot be restored from it. For data
   protection, enable Firestore point-in-time recovery and scheduled
   backups, and keep data exports in a private location only.
