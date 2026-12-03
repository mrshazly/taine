# Wings for Hope System for Patients and Wounds

English-language patient and wound-care workspace using Firebase Authentication and Cloud Firestore.

## Data model

- `patients/{patientId}` — one document per patient; the English patient name is required. Records are archived with `archived: true`, not deleted.
- `patients/{patientId}/attachments/{attachmentId}` — attachment metadata and a `dataBase64` payload. Client-side maximum raw file size: 500 KB. This is a small-file workflow only; Firebase Storage is not enabled.
- `patients/{patientId}/tasks/{taskId}` — medical requests and follow-ups with assignee, due date, status, contact notes, and optional doctor/center references.
- `patients/{patientId}/timeline/{entryId}` and `/interactions/{interactionId}` — append-only case events and contact log entries.
- `patients/{patientId}/services/{serviceId}` and `/costs/{costId}` — services received and EGP costs with optional evidence attachment.
- `doctors/{doctorId}`, `centers/{centerId}`, `teamDirectory/{memberId}`, and `userAccess/{uid}` — care directories and authorization profiles.

## Reports and safeguards

Reports download as `.xlsx` workbooks in the browser via SheetJS; no TXT export is provided. Firebase rules deny deletes and protect patient, task, directory, and access-profile operations. Rules in this worktree have not been deployed to production. No Firebase Storage or billing has been enabled.

## Run / deploy

The Firebase project alias in `.firebaserc` is `wfh-wounds`. Static hosting files are in `hosting/`; Cloud Functions remain under `functions/`. Do not deploy rules or application code to production without a reviewed backup, permission review, and explicit deployment authorization.
