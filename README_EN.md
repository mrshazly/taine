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

Reports & exports are available from Settings for roles with report access and download as `.xlsx` workbooks in the browser via SheetJS; no TXT export is provided. Firestore rules protect patient, task, directory, and access-profile operations. App roles are read from `userAccess` when a profile exists, and a verified primary administrator identity is checked server-side in Firestore rules. The app does not delete patient records or Firebase Authentication users.

Patient email is optional, and the patient form and overview do not expose an emergency-contact field. Desktop patient forms retain the existing styling while using aligned field layouts.

## Task, service, and cost workflow

Follow-up requests remain standalone task records with their own assignee, due date, status, contact notes, and completion confirmation. Completing a follow-up does not create or update a Medical Service, timeline entry, or service Cost request. Medical Services are recorded separately from the Medical Services tab; an In Progress service may create its own linked Cost request. Staff may still record a follow-up cost and attach evidence where permitted. Cost evidence choices are Invoice, Bank transfer, Wallet transfer, and Uber receipt; those files remain available through the cost record and are excluded from the general attachment list and ZIP. Only the primary Super Admin may edit or delete service, cost, and timeline records; attachment previews/downloads remain available to authorized app users.

## Primary Super Admin and app access

The verified account `captintito22@gmail.com` is the protected primary Super Admin. It is omitted from the Team members directory and cannot be edited, reassigned, or deactivated in the app. The fixed verified email is recognized by the Firestore rules, so no callable bootstrap function is needed.

On the current Spark-compatible workflow, the primary Super Admin can invite by email (no Firebase UID entry required), edit the name, phone number, and Staff/Manager/Volunteer app role; temporarily remove or restore app access; or permanently delete a member from the app roster. Permanent removal deletes the app profile, directory entry, and pending invitation, and records a revocation so stale sign-in claims cannot keep granting app access. It does not delete or disable the separate Firebase Authentication account. A removed person can return only if the Super Admin explicitly invites them again by email; an existing, verified Firebase Authentication account claims that invitation on first sign-in. The Super Admin can create a Firebase Authentication email/password account using a temporary password (minimum 12 characters); Firebase sends the account-verification email. The temporary password is sent only to Firebase Authentication and is not saved in Firestore. If the email already belongs to an Auth account, the Super Admin can instead issue an app invitation for that existing verified account. If app-profile writes fail after account creation, an invitation is saved where possible so the user can claim app access after verifying and signing in. Members can submit a password-change request from Settings; only the Super Admin can review requests and send a Firebase password-reset email. Permanent app-roster removal does not disable or delete the separate Firebase Authentication account. Removing app access marks the Firestore authorization profile inactive; Firestore rules then deny that user access to protected app data. Sign-in email cannot be changed from this screen. These workflows avoid Cloud Functions and a Blaze-plan upgrade.

## Firestore rules tests

Run `cd rules-tests && npm ci` and then `npx --yes firebase-tools@13.29.2 emulators:exec --only firestore --project demo-wfh-wounds "cd rules-tests && npm run test:all"` to run every rules/workflow test file sequentially in the Firestore Emulator. For real browser interaction tests, run `npx --yes firebase-tools@13.29.2 emulators:exec --only hosting,firestore,auth --project demo-wfh-wounds "cd rules-tests && npm run test:e2e"`. Cypress launches the actual hosted app against local Auth and Firestore emulators, seeds a synthetic manager and 55 tasks, then verifies sign-in and next/previous page navigation without skipped or duplicate records. Emulator wiring is restricted to localhost/127.0.0.1 and the test fixture does not access production data. Use `npm run test:focused` for the focused role, task-completion, service/timeline, cost, receipt, and grouped injury-photo workflow. The focused suite creates a synthetic patient named `test` in the emulator only; it does not create a production patient. `npm test` runs the legacy rules suite only. The legacy suite may hit the Firestore Emulator expression-evaluation limit; distinguish this known baseline issue from focused workflow results.

## Run / deploy

The Firebase project alias in `.firebaserc` is `wfh-wounds`. Static Hosting files are in `hosting/`; the app-only staff workflow uses Firestore directly and does not deploy Cloud Functions. After emulator and access-control review, deploy to the existing project with `firebase deploy --only hosting,firestore:rules --project wfh-wounds`. This does not create a project, change billing, deploy Storage rules, or deploy Functions. Back up production rules before deployment; authorization-rule changes can affect existing accounts.
