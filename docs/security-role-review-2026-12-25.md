# Role / access review — WFH WOUNDS (2026-12-25)

Report only. No access rules were changed by this review; the attachment
validation added the same day does not change who can read or write what.

## How access works today

- **Super Admin**: one hardcoded, email-verified bootstrap identity in
  `firestore.rules`. Only this identity manages invites (`appInvites`),
  access profiles (`userAccess`), revocations (`appAccessRevocations`),
  and the team directory writes.
- **Manager**: `permission()` grants managers view/edit/**delete** patients,
  manage tasks, manage directory, view reports, and manage settings.
  Managers can also edit/delete every patient-tab record (tasks, timeline,
  services, costs, attachments, Proton links) and read `recordLogs`.
- **Staff**: permission flags on the `userAccess` profile. In practice the
  storable flags are `viewPatients`, `editPatients`, `manageUsers`,
  `viewReports`, `manageSettings` (invite claims only ever grant
  `viewPatients`). `editPatients` also unlocks task read/update and
  creating care records; `manageUsers` only reaches app settings, since
  profile writes stay Super-Admin-only.
- **Volunteer**: read **all** patients and every subcollection (attachments
  incl. base64 file data, costs, services, timeline, interactions, Proton
  links), plus doctors/centers, app settings, and the team directory.
  Volunteers can append tasks, interactions, timeline entries, services,
  costs, and attachments, but cannot edit/delete them, cannot create
  patients (the `addPatients` grant for volunteers is dead code —
  `canAddPatients()` excludes volunteers), and cannot read tasks.
- Good baseline: email verification is required, `mustChangePassword`
  claims are blocked, revocations override profiles, invite claiming is
  email- and role-checked, doctors/centers cannot be deleted, and
  `recordLogs` are append-only.

## Findings (highest first)

1. **No per-patient scoping.** Anyone with `viewPatients` — including every
   volunteer and view-only staff — can list and read every patient, every
   attachment, every cost, and every Proton Drive link. Firestore rules
   cannot redact individual fields, so scoping would need assigned-patient
   checks in rules (e.g. an `assignedUids` list on the patient) or split
   documents. This is the biggest exposure if volunteers are external.
2. **Proton links are readable and creatable by all viewers.**
   `canAccessPatientProtonLinks()` covers volunteers and any
   `viewPatients` staff for both read and create; only edit/delete need a
   manager. A Proton link is effectively external folder access — consider
   restricting create (and maybe read) to manager/admin/`editPatients`.
3. **Legacy custom-claims fallback.** If a user has no `userAccess`
   profile and no revocation, rules trust `role`/`permissions` custom
   claims, skipping the profile active/email-match checks. No claims are
   set today, but a stale claim plus a deleted profile would silently
   restore access. Recommend removing the fallback after confirming no
   Auth user carries claims.
4. **Legacy `appData` paths.** `appData/sharedPatients` and
   `users/{uid}/appData/patients` are still readable/writable by
   view/edit-patient users but are unused by the current client (0
   references). They bypass per-record validation. Recommend deleting
   these rule blocks (and the documents, after a backup) once confirmed
   empty/unused.
5. **Manager delete rights contradict the README.** README says "The app
   does not delete patient records", but managers (and `deletePatients`
   holders) can hard-delete patients and all tab records. Audit logging
   is client-side only — rules do not require a `recordLogs` entry in the
   same batch as a delete. Recommend deciding: remove manager delete,
   switch to archive/soft-delete, and/or require an audit entry via
   `existsAfter()` checks.
6. **Team directory exposure.** Volunteers and any active profile can read
   `teamDirectory` (names, emails, phones, roles). Consider restricting
   to admin/manager/staff.
7. **Thin field validation outside attachments.** Patient/doctor/center
   writes validate only the enhancement fields and injury type; costs,
   services, timeline, and tasks accept arbitrary fields/amounts from
   their creators (including volunteers creating costs). Recommend
   allowlists + size caps per collection, rolled out carefully so legacy
   documents still update.
8. **Invite role power.** An invite with role `manager` immediately grants
   near-admin patient rights on claim. That is by design, but invites
   should be treated as privileged grants; the Super-Admin-only creation
   rule already enforces who can issue them.
9. **`recordLogs` creation** is open to any verified, non-revoked signed-in
   user whose batch actually changes the audited record, and `actorName`
   is free text. Impact is low (the write itself needs patient access),
   but tying creation to `canViewPatients()` would be cleaner.

## Recommended order if changes are approved later

1. Remove legacy `appData` rule paths; remove the custom-claims fallback.
2. Restrict Proton-link create; restrict `teamDirectory` read.
3. Decide manager delete policy; require audit entries for deletes.
4. Add per-collection field validation (costs/services/tasks first).
5. Longer term: per-patient assignment scoping for volunteers/viewers.
