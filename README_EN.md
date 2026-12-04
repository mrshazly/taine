# Wings for Hope System for Patients and Wounds

English-language patient and wound-care workspace using Firebase Authentication and Cloud Firestore.

## Data model

- `patients/{patientId}` — one document per patient; the English patient name is required. Records are archived with `archived: true`, not deleted.
- `patients/{patientId}/attachments/{attachmentId}` — attachment metadata and a `dataBase64` payload. Client-side maximum raw file size: 500 KB. This is a small-file workflow only; Firebase Storage is not enabled. Travel document, referral document, and one-or-many injury photos are supported; attachments can be previewed/downloaded individually or downloaded together as a ZIP.
- `patients/{patientId}/tasks/{taskId}` — medical requests and follow-ups with assignee, due date, status, contact notes, and optional doctor/center references.
- `patients/{patientId}/timeline/{entryId}` and `/interactions/{interactionId}` — case events and legacy contact-log records. Contact log is no longer exposed as a patient page tab.
- `patients/{patientId}/services/{serviceId}` and `/costs/{costId}` — patient services and EGP costs with optional evidence attachment.
- `doctors/{doctorId}`, `centers/{centerId}`, `teamDirectory/{memberId}`, and `userAccess/{uid}` — care directories and authorization profiles.

## Reports and safeguards

Reports download as `.xlsx` workbooks in the browser via SheetJS; no TXT export is provided. Firestore rules protect patient, task, directory, and access-profile operations. App roles are read from `userAccess` when a profile exists, and a verified primary administrator identity is checked server-side in Firestore rules. The app does not delete patient records or Firebase Authentication users.

Patient email is optional, and the patient form and overview do not expose an emergency-contact field. Desktop patient forms retain the existing styling while using aligned field layouts.

## Task, service, and cost workflow

An assigned staff member can complete a task only after confirming the patient's attendance/completion. Completion atomically creates a Medical Service and Case Timeline entry. The task then moves to cost reporting, where the assignee may record a cost and attach supporting evidence. Cost evidence choices are Invoice, Bank transfer, Wallet transfer, and Uber receipt; those files remain available through the cost record and are excluded from the general attachment list and ZIP. The Payment status form field and table column have been removed. Authorized managers may add services and costs manually without a task. Only the primary Super Admin may edit or delete service, cost, and timeline records; attachment previews/downloads remain available to authorized app users.

## Primary Super Admin and app access

The verified account `captintito22@gmail.com` is the protected primary Super Admin. It is omitted from the Team members directory and cannot be edited, reassigned, or deactivated in the app. The fixed verified email is recognized by the Firestore rules, so no callable bootstrap function is needed.

On the current Spark-compatible workflow, the primary Super Admin can invite by email (no Firebase UID entry required), edit the name, phone number, and Staff/Manager/Volunteer app role, and remove or restore app access. A person with an existing, verified Firebase Authentication account claims the app invitation automatically on first sign-in, when the app links the invite to that account UID. The app does not create a Firebase Authentication account; the user must already have one, and the app does not send invitation email. Removing app access marks the Firestore authorization profile inactive; Firestore rules then deny that user access to protected app data. Firebase Authentication accounts are not disabled or deleted, and sign-in email cannot be changed from this screen. These limitations avoid Cloud Functions and a Blaze-plan upgrade.

## Firestore rules tests

Run `cd rules-tests && npm ci` and then `firebase emulators:exec --only firestore --project demo-wings-for-hope "cd rules-tests && npm run test:focused"` for the focused role, task-completion, service/timeline, cost, receipt, and grouped injury-photo workflow. The focused suite creates a synthetic patient named `test` in the emulator only; it does not create a production patient. Use `npm test` for the broader legacy suite. The legacy full-suite command may hit the Firestore Emulator expression-evaluation limit; distinguish this known baseline issue from focused workflow results.

## Run / deploy

The Firebase project alias in `.firebaserc` is `wfh-wounds`. Static Hosting files are in `hosting/`; the app-only staff workflow uses Firestore directly and does not deploy Cloud Functions. After emulator and access-control review, deploy to the existing project with `firebase deploy --only hosting,firestore:rules --project wfh-wounds`. This does not create a project, change billing, deploy Storage rules, or deploy Functions. Back up production rules before deployment; authorization-rule changes can affect existing accounts.
