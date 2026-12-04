const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment, assertSucceeds, assertFails,
} = require('@firebase/rules-unit-testing');
const {
  doc, collection, setDoc, getDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp,
} = require('firebase/firestore');

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-wings-for-hope',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'patients/test-patient/tasks/t1'), { title: 'Clinic visit', assignedToUid: 'staff-1', status: 'Required' });
      await setDoc(doc(db, 'patients/test-patient/tasks/t2'), { title: 'Follow-up call', assignedToUid: 'staff-1', status: 'Required' });
      await setDoc(doc(db, 'teamDirectory/staff-2'), { uid: 'staff-2', email: 'staff2@example.com', name: 'Staff Two', role: 'staff', active: true });
      await setDoc(doc(db, 'userAccess/staff-1'), { email: 'staff@example.com', role: 'staff', active: true, permissions: { viewPatients: true } });
      await setDoc(doc(db, 'userAccess/disabled'), { email: 'disabled@example.com', role: 'admin', active: false, permissions: { viewPatients: true } });
    });

    const primary = env.authenticatedContext('super-admin', { email: 'captintito22@gmail.com', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(primary, 'userAccess/staff-2'), {
      email: 'staff2@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Staff Two', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const manager = env.authenticatedContext('manager', { email: 'manager@example.com', email_verified: true, role: 'manager' }).firestore();
    await assertFails(updateDoc(doc(manager, 'userAccess/staff-2'), { role: 'staff', active: false }));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient'), {
      patientName: 'test', phone: '0000000000', injuryType: 'Synthetic test only', createdAt: serverTimestamp(), createdBy: 'manager',
    }));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient/attachments/injury-photo-1'), {
      name: 'Test injury photo 1', type: 'Injuries photos', mimeType: 'image/png', size: 1,
      dataBase64: 'YQ==', groupId: 'injury-photo-group', groupName: 'Synthetic injury photos',
      createdAt: serverTimestamp(), createdBy: 'manager',
    }));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient/attachments/injury-photo-2'), {
      name: 'Test injury photo 2', type: 'Injuries photos', mimeType: 'image/png', size: 1,
      dataBase64: 'Yg==', groupId: 'injury-photo-group', groupName: 'Synthetic injury photos',
      createdAt: serverTimestamp(), createdBy: 'manager',
    }));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient/services/manual-service'), {
      name: 'Manual consultation', date: '2026-12-04', createdAt: serverTimestamp(), createdBy: 'manager',
    }));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient/costs/manual-cost'), {
      description: 'Manual transport', amount: 150, currency: 'EGP', date: '2026-12-04',
      createdAt: serverTimestamp(), createdBy: 'manager',
    }));

    const inactive = env.authenticatedContext('disabled', { email: 'disabled@example.com', email_verified: true, role: 'admin', permissions: { viewPatients: true } }).firestore();
    await assertFails(getDoc(doc(inactive, 'patients/test-patient')));

    const staff = env.authenticatedContext('staff-1', { email: 'staff@example.com', email_verified: true, permissions: { viewPatients: true } }).firestore();
    const batch = writeBatch(staff);
    const task = doc(staff, 'patients/test-patient/tasks/t1');
    const service = doc(collection(staff, 'patients/test-patient/services'));
    const timeline = doc(collection(staff, 'patients/test-patient/timeline'));
    batch.update(task, {
      status: 'Completed', completionConfirmed: true, patientAttendance: 'confirmed',
      completionServiceId: service.id, completionTimelineId: timeline.id, costStatus: 'pending',
      updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    });
    batch.set(service, { name: 'Clinic', date: '2026-12-04', taskId: 't1', createdAt: serverTimestamp(), createdBy: 'staff-1' });
    batch.set(timeline, { title: 'Visit completed', eventDate: '2026-12-04', taskId: 't1', createdAt: serverTimestamp(), createdBy: 'staff-1' });
    await assertSucceeds(batch.commit());
    await assertFails(updateDoc(doc(staff, 'patients/test-patient/tasks/t2'), {
      status: 'Completed', completionConfirmed: true, updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    }));
    await assertSucceeds(setDoc(doc(staff, 'patients/test-patient/costs/task-cost'), {
      description: 'Clinic fee', amount: 300, currency: 'EGP', date: '2026-12-04',
      paymentStatus: 'Paid manually', taskId: 't1', createdAt: serverTimestamp(), createdBy: 'staff-1',
    }));
    await assertSucceeds(setDoc(doc(staff, 'patients/test-patient/attachments/task-receipt'), {
      name: 'receipt.txt', type: 'Invoice / receipt', mimeType: 'text/plain', size: 1,
      dataBase64: 'YQ==', taskId: 't1', createdAt: serverTimestamp(), createdBy: 'staff-1',
    }));
    await assertSucceeds(updateDoc(task, {
      costStatus: 'recorded', costReportedAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    }));
    await assertFails(updateDoc(service, { name: 'Unauthorized edit' }));
    await assertSucceeds(updateDoc(doc(primary, `patients/test-patient/services/${service.id}`), { name: 'Corrected by admin', updatedAt: serverTimestamp(), updatedBy: 'super-admin' }));
    await assertSucceeds(deleteDoc(doc(primary, `patients/test-patient/timeline/${timeline.id}`)));

    console.log('PASS: primary Super Admin creates app access; manager cannot change roles');
    console.log('PASS: inactive userAccess profile blocks stale admin claims');
    console.log('PASS: assigned staff completes task with matching service and timeline batch');
    console.log('PASS: staff records task costs and receipts; direct completion without records is denied');
    console.log('PASS: managers can add task-free medical services and costs');
    console.log('PASS: synthetic patient “test” has multiple grouped injury-photo attachments');
    console.log('PASS: staff cannot edit records; Super Admin can edit and delete');
  } finally { await env.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
