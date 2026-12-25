# Weekly automatic backup — WFH WOUNDS

Firestore point-in-time recovery (PITR) and scheduled Firestore backups both
require billing (Blaze); this project is on Spark with billing disabled, so
the weekly safety net is a full export to the **private** backup repo
`mrshazly/wfh-wounds-backup`. Never push backup output to this public repo —
it contains patient data and Auth password hashes.

## What runs

```bash
cd ~/workspace/projects/wounded-care-tracker
node scripts/weekly-backup.mjs            # label defaults to YYYY-MM-DD-weekly
node scripts/weekly-backup.mjs --dry-run  # counts only, writes nothing
```

The script reuses the authorized Firebase CLI login in
`~/workspace/tools/firebase-cli` and writes a dated folder into
`~/workspace/projects/wfh-wounds-backup/` containing:

- `firestore/<collection>.full.json` — every root collection, recursively
  including patient subcollections (raw REST documents)
- `firestore-decoded/<collection>.json` — same data, plain decoded values
- `auth/users.json` — `firebase auth:export` (includes password hashes)
- `config/` — `firebase.json`, `firestore.rules`, `storage.rules`,
  `.firebaserc`, `index.html`, `service-worker.js`, `manifest.webmanifest`
- `manifest.json` (counts + app repo HEAD), `README.md`, `SHA256SUMS`

Files are written `0600` in `0700` folders. The script refuses to write
inside the public app repo or overwrite an existing backup folder.

## After the export (agent step)

1. Verify `mrshazly/wfh-wounds-backup` is still **private**
   (`search_repositories` → `private: true`).
2. Push only the new dated folder to that repo's `main` via the GitHub
   connector `push-files` route, and record the sync entry.
3. Report the backup commit SHA and the patient/doctor/center counts.

## Schedule

Weekly, e.g. every Monday ~03:00 Africa/Cairo, run the export + private
push above and report the commit. If a run fails, report the failure —
do not silently skip a week.
