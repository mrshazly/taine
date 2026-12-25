const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, deleteDoc, serverTimestamp } = require('firebase/firestore');

const collections = ['tasks', 'timeline', 'services', 'costs', 'attachments', 'protonLinks'];

function seedRecord(collection, role, uid) {
  const base = { createdAt: new Date('2026-12-06T12:00:00Z'), createdBy: uid };
  if (collection === 'tasks') return { ...base, title: `${role} task`, status: 'In Progress', assignedToUid: 'someone-else' };
  if (collection === 'timeline') return { ...base, title: `${role} event`, eventDate: '2026-12-06' };
  if (collection === 'services') return { ...base, name: `${role} service`, outcome: 'inprogress', notes: 'initial note' };
  if (collection === 'costs') return { ...base, description: `${role} cost`, amount: 100, currency: 'EGP', requestType: 'medical_service', requestStatus: 'open' };
  if (collection === 'attachments') return { ...base, name: `${role}.pdf`, type: 'Medical report', mimeType: 'application/pdf', size: 9, dataBase64: 'JVBERi0xLjcK' };
  return { ...base, label: `${role} link`, url: 'https://drive.proton.me/urls/ABCD-1234' };
}

function updateFor(collection, uid) {
  if (collection === 'tasks') return { title: 'Edited task' };
  if (collection === 'timeline') return { title: 'Edited timeline entry' };
  if (collection === 'services') return { outcome: 'done', notes: 'Edited service notes' };
  if (collection === 'costs') return { amount: 250 };
  if (collection === 'attachments') return { name: 'Edited attachment.pdf', updatedAt: serverTimestamp(), updatedBy: uid };
  return { label: 'Edited Proton link', url: 'https://drive.proton.me/urls/EFGH-5678' };
}

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-manager-patient-records',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'patients/p1'), { patientName: 'Synthetic patient' });
      for (const [uid, role] of [['manager', 'manager'], ['volunteer', 'volunteer'], ['staff', 'staff']]) {
        await setDoc(doc(db, `userAccess/${uid}`), {
          email: `${uid}@example.com`, role, active: true, permissions: { viewPatients: true, addPatients: role === 'volunteer' },
        });
      }
      for (const role of ['manager', 'volunteer', 'staff', 'root']) {
        const uid = role === 'root' ? 'root' : role;
        for (const collection of collections) {
          await setDoc(doc(db, `patients/p1/${collection}/${role}-${collection}`), seedRecord(collection, role, uid));
        }
      }
      await setDoc(doc(db, 'patients/p1/costs/manager-cost-success'), seedRecord('costs', 'manager-success', 'manager'));
    });

    const manager = env.authenticatedContext('manager', { email: 'manager@example.com', email_verified: true }).firestore();
    const volunteer = env.authenticatedContext('volunteer', { email: 'volunteer@example.com', email_verified: true }).firestore();
    const staff = env.authenticatedContext('staff', { email: 'staff@example.com', email_verified: true }).firestore();
    const root = env.authenticatedContext('root', { email: 'captintito22@gmail.com', email_verified: true }).firestore();

    for (const collection of collections) {
      const managerRef = doc(manager, `patients/p1/${collection}/manager-${collection}`);
      await assertSucceeds(updateDoc(managerRef, updateFor(collection, 'manager')), `manager should edit ${collection}`);
      if (collection === 'attachments') {
        await assertFails(updateDoc(managerRef, { dataBase64: 'Yg==' }), 'attachment bytes must not be editable');
      }
      await assertSucceeds(deleteDoc(managerRef), `manager should delete ${collection}`);

      const rootRef = doc(root, `patients/p1/${collection}/root-${collection}`);
      await assertSucceeds(updateDoc(rootRef, updateFor(collection, 'root')), `Super Admin should edit ${collection}`);
      await assertSucceeds(deleteDoc(rootRef), `Super Admin should delete ${collection}`);

      for (const [db, role] of [[volunteer, 'volunteer'], [staff, 'staff']]) {
        const recordRef = doc(db, `patients/p1/${collection}/${role}-${collection}`);
        await assertFails(updateDoc(recordRef, updateFor(collection, role)), `${role} must not edit ${collection}`);
        await assertFails(deleteDoc(recordRef), `${role} must not delete ${collection}`);
      }
    }

    const managerCost = doc(manager, 'patients/p1/costs/manager-cost-success');
    await assertSucceeds(updateDoc(managerCost, {
      requestStatus: 'success', amount: 0, reportAttachmentId: null,
      requestedReportAttachmentId: null, attachmentId: null,
      closedAt: serverTimestamp(), closedBy: 'manager',
    }), 'manager should close a service Cost request successfully without a report');

    console.log('PASS: manager and Super Admin can edit/delete tasks, timeline, services, costs, attachments and Proton links; staff and volunteers cannot; managers can close Cost Success without a Linked report; attachment bytes remain immutable.');
  } finally {
    await env.cleanup();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
