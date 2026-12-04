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

Reports download as `.xlsx` workbooks in the browser via SheetJS; no TXT export is provided. Firebase rules deny deletes and protect patient, task, directory, and access-profile operations. Authorization profiles are changed only through protected Cloud Functions, not directly from the client. No Firebase Storage or billing has been enabled.

## Primary Super Admin and staff accounts

The verified account `captintito22@gmail.com` is the protected primary Super Admin. It is omitted from the Team members directory and cannot be edited, reassigned, or deactivated from the staff-management UI. If the account has not been initialized yet, sign in with that verified address and use **Settings → Enable Super Admin** once; the backend's bootstrap lock prevents another user from taking over.

After initialization, the primary Super Admin can add staff accounts, update names, email addresses, phone numbers, and Staff/Manager/Volunteer roles, and remove or restore access. “Remove access” disables Firebase Authentication and marks the profile inactive; it does not permanently delete the account or its related records. New accounts and changed email addresses must be verified using the in-app verification email before the user can access protected data. All account and role changes go through Admin SDK Cloud Functions.

## Firestore rules tests

Run `cd rules-tests && npm ci` and then `firebase emulators:exec --only firestore --project demo-wings-for-hope "cd rules-tests && npm test"` to test anonymous denial, claims-based access, assignee-only workflow updates, append-only history, directory permissions, and denial of direct client writes to authorization profiles. The Firestore Emulator suite should be run before deployment; the current full-suite command may fail if the emulator hits its expression-evaluation limit.

## Run / deploy

The Firebase project alias in `.firebaserc` is `wfh-wounds`. Static hosting files are in `hosting/`; Cloud Functions remain under `functions/`. Set `BOOTSTRAP_ADMIN_EMAIL=captintito22@gmail.com` in the Functions environment (this address is the fallback) and deploy Hosting, Functions, and Firestore rules together after emulator and access-control review. Back up production rules before deployment; changing authorization rules can affect existing accounts. Do not enable Firebase Storage or billing as part of this design.
