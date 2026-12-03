# Wings for Hope System for Patients and Wounds

English-language patient and wound-care workspace using Firebase Authentication and Cloud Firestore.

## Data model

- `patients/{patientId}` — one document per patient; the English patient name is required. Records are archived with `archived: true`, not deleted.
- `patients/{patientId}/attachments/{attachmentId}` — attachment metadata and a `dataBase64` payload. Client-side maximum raw file size: 500 KB. This is a small-file workflow only; Firebase Storage is not enabled.
- `patients/{patientId}/tasks/{taskId}` — medical requests and follow-ups with assignee, due date, status, contact notes, and optional doctor/center references.
- `patients/{patientId}/timeline/{entryId}` and `/interactions/{interactionId}` — append-only case events and contact log entries.
- `patients/{patientId}/services/{serviceId}` and `/costs/{costId}` — patient services and EGP costs with optional evidence attachment.
- `doctors/{doctorId}`, `centers/{centerId}`, `teamDirectory/{memberId}`, and `userAccess/{uid}` — care directories and authorization profiles.

## Reports and safeguards

Reports download as `.xlsx` workbooks in the browser via SheetJS; no TXT export is provided. Firebase rules deny deletes and protect patient, task, directory, and access-profile operations. No Firebase Storage or billing has been enabled.

## Firestore rules tests

Run `cd rules-tests && npm install && npm test` inside `firebase emulators:exec --only firestore --project demo-wings-for-hope ...` to test anonymous denial, claims-based access, assignee-only workflow updates, append-only history, and directory permissions. These tests passed against the local Firestore Emulator before production deployment.

## Run / deploy

The Firebase project alias in `.firebaserc` is `wfh-wounds`. Static hosting files are in `hosting/`; Cloud Functions remain under `functions/`. Production rules should be backed up and reviewed before deployment. Do not enable Firebase Storage or billing as part of this design.
