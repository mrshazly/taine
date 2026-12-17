const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } = require('firebase/firestore');

(async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'index.html'), 'utf8');
  const rootHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.equal(rootHtml, html, 'root index.html must mirror the deployed hosting source');
  assert.match(html, /reportAttachmentId===id\|\|x\.requestedReportAttachmentId===id/, 'attachment deletion must protect linked service reports');
  assert.match(html, /Notes about service type/, 'Medical Service form must include free-form service notes');
  assert.match(html, /\['inprogress','In Progress'\]/, 'Medical Service outcome must use the requested dropdown');
  assert.doesNotMatch(html, /input\('attachmentId','Linked report \/ scan'/, 'Medical Service form must not show Linked report');
  assert.match(html, /if\(data\.outcome==='inprogress'\)/, 'only In Progress services should create a Cost request');
  assert.match(html, /data-cancel-service-cost/, 'Cost view must expose a request cancellation action');
  assert.match(html, /outcome:'canceled'/, 'canceling a Cost request must cancel its linked service');
  assert.match(html, /\.patient-overview-grid\{grid-template-columns:minmax\(0,4fr\) minmax\(0,1fr\)/, 'overview should use a flexible 80/20 layout');
  assert.match(html, /patient-basic-info-grid.*auto-fit.*treatment-notes-summary/s, 'Basic Information boxes should fit available width and Treatment notes should adapt across columns');
  assert.match(html, /adaptiveContentBoxes.*auto-fit.*grid-auto-rows:max-content/s, 'cards and form grids throughout the app should size adaptively without equal-height empty boxes');
  assert.match(html, /outcome:'inprogress',notes:o\.completionOutcome/, 'task-completed services begin In Progress and create their Cost request');
  assert.match(html, /uid:state\.user\.uid,page:state\.page/, 'navigation state must be scoped to the signed-in account');
  assert.match(html, /saved\.uid!==state\.user\.uid/, 'a different account must start at the Patients home page');
  assert.match(html, /data-success-service-cost/, 'Cost view must expose the Success action');
  assert.match(html, /data-fail-service-cost/, 'Cost view must expose the Failed action');
  assert.match(html, /const names=\['attachments','tasks','interactions','timeline','services','costs','protonLinks'\]/, 'patient deletion should remove Proton links with other patient subcollections');
  assert.match(html, /data-delete-cost[\s\S]*costStatus='service_request_open'[\s\S]*batch\.update\(taskRef/, 'deleting a task-linked Cost should reconcile the task cost status atomically');
  assert.match(html, /taskPageSize:50[\s\S]*query=sub\(patient\.id,'tasks'\)[\s\S]*\.limit\(Math\.max\(1,remaining\+1\)\)[\s\S]*startAfter\(taskCursor\)/, 'task lists should fetch bounded, patient-scoped cursor pages rather than the full collection');
  assert.ok(['prevTaskPage', 'nextTaskPage', 'taskPageStatus'].every(fragment => html.includes(fragment)), 'task list should expose accessible previous/next pagination controls');
  assert.match(html, /const localEmulatorHost=location\.hostname==='localhost'\|\|location\.hostname==='127\.0\.0\.1'[\s\S]*if\(localEmulatorHost\)\{auth\.useEmulator[\s\S]*db\.useEmulator/, 'Firebase emulators should be used only on loopback hosts for browser tests');
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="modalTitle"/, 'modal should be exposed to assistive technology');
  assert.ok(['Escape', 'keydown', 'modalReturnFocus', '.focus()'].every(fragment => html.includes(fragment)), 'modal should support Escape, keyboard focus management, and focus restoration');
  assert.match(html, /id="email"[^>]*aria-label="Work email"/, 'sign-in fields should expose accessible names');
  assert.doesNotMatch(html, /Current payment attachment|viewCurrentCostEvidence|downloadCurrentCostEvidence/, 'Cost edit form must not render a duplicate current-attachment preview');
  assert.match(html, /const costRows=costs\.map[\s\S]*costEvidenceSummary\(x\)/, 'all Cost evidence files must remain viewable from the Costs tab');
  assert.match(html, /function costEvidenceEntries[\s\S]*evidenceAttachments[\s\S]*attachmentId/, 'cost attachments must support multiple new files and preserve legacy attachmentId records');
  assert.match(html, /function costEvidencePickerMarkup[\s\S]*name=\"evidenceFiles\"[\s\S]*multiple/, 'Cost forms must provide a multiple-file picker');
  assert.match(html, /recordType:'cost',[\s\S]*action:'CREATE'/, 'Cost changes must append audit metadata');
  assert.match(html, /function appendRecordAudit[\s\S]*changedFields[\s\S]*recordLogs/, 'audit logs must record actor/action/changed field names without clinical values');
  assert.match(html, /data-home-nav[\s\S]*nav\('patients'\)/, 'application logo/home control must navigate to Patients');
  assert.match(html, /textArea\('purpose','Purpose of cost \/ details',values\.purpose\|\|''/ , 'cost form should provide an editable purpose/details field');
  assert.match(html, /costData=\{description:o\.description\.trim\(\),purpose:o\.purpose\.trim\(\)/, 'cost purpose must be saved with normal cost records');
  assert.match(html, /batch\.update\(costRef,costData\)/, 'cost purpose must be saved when closing a service Cost request');
  assert.match(html, /heads=\['Description','Purpose \/ details','Amount \/ state'/, 'Costs tab should include the purpose column');
  assert.match(html, /'Payment receipt \/ Drive status','Request status \/ Actions'/, 'Costs tab should group receipt with Drive status and request status with actions into distinct columns');
  assert.match(html, /cost-paired-cell[\s\S]*cost-paired-item[\s\S]*border:1px solid var\(--line\)/, 'the two grouped cost columns should have independently styled sections');
  assert.match(html, /method:'update',data:\{\.\.\.data\},recordData:data/, 'patient edits must update rather than replace the existing patient document');
  assert.match(html, /dateTime\(p\.updatedAt\|\|p\.createdAt\)/, 'the patient directory should display the actual latest update timestamp');
  assert.match(html, /dateTime\(item\.createdAt\)[\s\S]*record-log-action/, 'activity log rows should display precise event times');
  assert.match(html, /textArea\('phoneNumbers','Phone numbers \(one per line\)'[\s\S]*phones=normalizePhoneNumbers/, 'patient and directory forms should support multiple phone numbers');
  assert.match(html, /input\('mapUrl','Google Maps link \(optional\)'[\s\S]*if\(mapUrl&&!isGoogleMapsUrl\(mapUrl\)\)/, 'Google Maps links should be optional and validated when supplied');
  assert.match(html, /function enableNativeSpellcheck\(root\)[\s\S]*field\.spellcheck=true[\s\S]*field\.setAttribute\('lang','en'\)/, 'spellcheck helper should enable English browser spellcheck on free-text controls');
  assert.match(html, /function modal\(title,body\)[\s\S]*enableNativeSpellcheck\(el\('modalBody'\)\)/, 'newly rendered forms should receive English browser spellcheck');
  assert.match(html, /function render\(\)[\s\S]*enableNativeSpellcheck\(root\)/, 'rendered pages should receive English browser spellcheck');
  assert.match(html, /unifiedGreenStatusBadgeStyles[\s\S]*\.pill:not\(\.warn\):not\(\.red\),\.drive-status\.yes\{[\s\S]*border-radius:999px[\s\S]*line-height:1\.2/, 'green status pills should share the same compact rounded shape while warning and error pills remain excluded');
  assert.match(html, /\.pill:not\(\.warn\):not\(\.red\),\.drive-status\.yes\{[^}]*background:#e8f6ed;color:#258347/, 'green statuses should use the same light-theme colors as Drive Status Yes');
  assert.match(html, /:root\[data-theme=\"dark\"\] \.pill:not\(\.warn\):not\(\.red\),:root\[data-theme=\"dark\"\] \.drive-status\.yes\{background:#173e2b;color:#8ae2a7/, 'green statuses should use the high-contrast Drive Status Yes colors in dark mode');
  assert.match(html, /id=\"costDriveFilter\"[\s\S]*value=\"yes\"[\s\S]*value=\"no\"/, 'Costs tab should offer All/Yes/No Drive Status filters');
  assert.match(html, /drive-status yes[\s\S]*drive-status no[\s\S]*title=\"Edit cost record\"[\s\S]*title=\"Delete cost record\"/, 'Drive statuses should be color-coded and cost actions should expose descriptive tooltips');
  assert.match(html, /spellcheck="true" lang="en" autocorrect="on"/, 'English text inputs should support browser-native spellcheck and autocorrection');
  assert.match(html, /function bindForm\(onSubmit,options=\{\}\)[\s\S]*if\(submitting\)return[\s\S]*submit\.disabled=true/, 'standard forms should reject repeated submissions and disable Save while processing');
  assert.match(html, /A matching patient already exists/, 'new patient creation should block matching identity records');
  const successHandler = html.match(/async function completeServiceCostSuccess\(pid,request\)\{([\s\S]*?)\nasync function closeServiceCostFailed/);
  assert.ok(successHandler, 'Success closure handler should be present');
  assert.doesNotMatch(successHandler[1], /serviceRef|sub\(pid,'services'\)|outcome:/, 'closing Cost as Success must not alter Medical Service outcome');

  const env = await initializeTestEnvironment({
    projectId: 'demo-service-cost-requests',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'patients/p1'), { patientName: 'Synthetic patient' });
      await setDoc(doc(db, 'userAccess/volunteer'), {
        email: 'volunteer@example.com', role: 'volunteer', active: true,
        permissions: { viewPatients: true, addPatients: true },
      });
      await setDoc(doc(db, 'userAccess/manager'), {
        email: 'manager@example.com', role: 'manager', active: true,
        permissions: { viewPatients: true },
      });
      await setDoc(doc(db, 'patients/p1/tasks/task-completion'), {
        title: 'Treatment visit', status: 'In Progress', assignedToUid: 'manager',
      });
    });

    const volunteer = env.authenticatedContext('volunteer', {
      email: 'volunteer@example.com', email_verified: true,
    }).firestore();
    const root = env.authenticatedContext('root', {
      email: 'captintito22@gmail.com', email_verified: true,
    }).firestore();
    const manager = env.authenticatedContext('manager', {
      email: 'manager@example.com', email_verified: true,
    }).firestore();

    async function createPair(db, serviceId, costId, name) {
      const batch = writeBatch(db);
      batch.set(doc(db, `patients/p1/services/${serviceId}`), {
        name, date: '2026-12-06', attachmentId: 'report-1', reportName: 'Scan.pdf',
        reportUploadedToProtonDrive: true, createdAt: serverTimestamp(), createdBy: 'volunteer',
      });
      batch.set(doc(db, `patients/p1/costs/${costId}`), {
        description: `Medical service cost: ${name}`, amount: 0, currency: 'EGP', date: '2026-12-06',
        evidenceType: '', receiptStatus: 'not_required', attachmentId: null,
        requestType: 'medical_service', requestStatus: 'open', serviceId,
        serviceName: name, requestedReportAttachmentId: 'report-1', reportAttachmentId: null,
        reportName: 'Scan.pdf', reportUploadedToProtonDrive: true,
        createdAt: serverTimestamp(), createdBy: 'volunteer',
      });
      await assertSucceeds(batch.commit());
    }

    const completion = writeBatch(manager);
    completion.update(doc(manager, 'patients/p1/tasks/task-completion'), {
      status: 'Completed', completionConfirmed: true, patientAttendance: 'confirmed',
      completionOutcome: 'Treatment completed', completedAt: '2026-12-06',
      completionServiceId: 'task-service', completionTimelineId: 'task-timeline',
      costStatus: 'service_request_open', updatedAt: serverTimestamp(), updatedBy: 'manager',
    });
    completion.set(doc(manager, 'patients/p1/services/task-service'), {
      name: 'Treatment visit', date: '2026-12-06', taskId: 'task-completion',
      reportUploadedToProtonDrive: null, attachmentId: null, reportName: '',
      createdAt: serverTimestamp(), createdBy: 'manager',
    });
    completion.set(doc(manager, 'patients/p1/timeline/task-timeline'), {
      title: 'Task completed: Treatment visit', eventDate: '2026-12-06',
      taskId: 'task-completion', createdAt: serverTimestamp(), createdBy: 'manager',
    });
    completion.set(doc(manager, 'patients/p1/costs/task-cost'), {
      description: 'Medical service cost: Treatment visit', amount: 0, currency: 'EGP',
      date: '2026-12-06', evidenceType: '', receiptStatus: 'not_required', attachmentId: null,
      requestType: 'medical_service', requestStatus: 'open', serviceId: 'task-service',
      serviceName: 'Treatment visit', taskId: 'task-completion', requestedReportAttachmentId: null,
      reportAttachmentId: null, reportName: '', reportUploadedToProtonDrive: null,
      createdAt: serverTimestamp(), createdBy: 'manager',
    });
    await assertSucceeds(completion.commit());

    await createPair(volunteer, 'service-success', 'cost-success', 'Imaging');
    await assertFails(updateDoc(doc(volunteer, 'patients/p1/services/service-success'), { outcome: 'unauthorized' }));
    await assertFails(updateDoc(doc(volunteer, 'patients/p1/costs/cost-success'), { requestStatus: 'success' }));
    await assertFails(deleteDoc(doc(volunteer, 'patients/p1/services/service-success')));
    await assertFails(deleteDoc(doc(volunteer, 'patients/p1/costs/cost-success')));

    await assertSucceeds(setDoc(doc(root, 'patients/p1/attachments/report-1'), {
      name: 'Scan.pdf', type: 'Medical report', mimeType: 'application/pdf', size: 1,
      dataBase64: 'YQ==', createdAt: serverTimestamp(), createdBy: 'root',
    }));
    await assertSucceeds(updateDoc(doc(root, 'patients/p1/costs/cost-success'), {
      requestStatus: 'success', amount: 1250, reportAttachmentId: null,
      requestedReportAttachmentId: null, attachmentId: null, receiptStatus: 'optional',
      closedAt: serverTimestamp(), closedBy: 'root',
    }));

    await createPair(volunteer, 'service-failed', 'cost-failed', 'Consultation');
    await assertSucceeds(updateDoc(doc(root, 'patients/p1/costs/cost-failed'), {
      requestStatus: 'failed', amount: 0, reportAttachmentId: null,
      requestedReportAttachmentId: null, attachmentId: null,
      receiptStatus: 'not_required', closedAt: serverTimestamp(), closedBy: 'root',
    }));

    console.log('PASS: service plus open Cost request is atomic for volunteers and completed tasks; volunteer edits/deletes remain denied; admin can close Success without a report and with an optional payment receipt, or Failed without attachments; historical report deletion guard and mirrored HTML are present.');
  } finally {
    await env.cleanup();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
