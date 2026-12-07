const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment, assertSucceeds, assertFails,
} = require('@firebase/rules-unit-testing');
const {
  doc, collection, setDoc, getDoc, getDocs, updateDoc, deleteDoc, writeBatch, serverTimestamp,
} = require('firebase/firestore');

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-wfh-focused-patient-records',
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
      await setDoc(doc(db, 'userAccess/volunteer-1'), {
        email: 'volunteer@example.com', role: 'volunteer', active: true,
        permissions: { viewPatients: true, editPatients: true, deletePatients: true, manageTasks: true },
      });
      await setDoc(doc(db, 'patients/test-patient/tasks/volunteer-assigned'), {
        title: 'Volunteer-assigned task', assignedToUid: 'volunteer-1', status: 'Required',
      });
    });

    const primary = env.authenticatedContext('super-admin', { email: 'captintito22@gmail.com', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(primary, 'userAccess/staff-2'), {
      email: 'staff2@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Staff Two', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    await assertSucceeds(setDoc(doc(primary, 'teamDirectory/staff-3'), {
      uid: 'staff-3', email: 'staff3@example.com', name: 'Staff Three', phone: '', role: 'staff', active: true,
    }));
    await assertSucceeds(setDoc(doc(primary, 'userAccess/staff-3'), {
      email: 'staff3@example.com', role: 'staff', active: true, permissions: { viewPatients: true },
      name: 'Staff Three', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    await assertSucceeds(setDoc(doc(primary, 'appInvites/new.member@example.com'), {
      email: 'new.member@example.com', name: 'New Member', phone: '', role: 'staff', active: true,
      permissions: { viewPatients: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const invitee = env.authenticatedContext('new-member-uid', { email: 'new.member@example.com', email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(invitee, 'appInvites/new.member@example.com')));
    const claimBatch = writeBatch(invitee);
    claimBatch.set(doc(invitee, 'userAccess/new-member-uid'), {
      email: 'new.member@example.com', role: 'staff', active: true, permissions: { viewPatients: true },
      name: 'New Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'new-member-uid',
    });
    claimBatch.set(doc(invitee, 'teamDirectory/new-member-uid'), {
      uid: 'new-member-uid', email: 'new.member@example.com', name: 'New Member', phone: '', role: 'staff', active: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'new-member-uid',
    });
    await assertSucceeds(claimBatch.commit());
    const mismatched = env.authenticatedContext('wrong-email-uid', { email: 'someone.else@example.com', email_verified: true }).firestore();
    const mismatchedBatch = writeBatch(mismatched);
    mismatchedBatch.set(doc(mismatched, 'userAccess/wrong-email-uid'), {
      email: 'new.member@example.com', role: 'staff', active: true, permissions: { viewPatients: true },
      name: 'New Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'wrong-email-uid',
    });
    mismatchedBatch.set(doc(mismatched, 'teamDirectory/wrong-email-uid'), {
      uid: 'wrong-email-uid', email: 'new.member@example.com', name: 'New Member', phone: '', role: 'staff', active: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'wrong-email-uid',
    });
    await assertFails(mismatchedBatch.commit());
    await assertFails(setDoc(doc(primary, 'appInvites/admin-role@example.com'), {
      email: 'admin-role@example.com', name: 'Invalid Role', phone: '', role: 'admin', active: true,
      permissions: { viewPatients: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const lockedLegacy = env.authenticatedContext('locked-legacy', {
      email: 'locked@example.com', email_verified: true, role: 'manager',
      permissions: { viewPatients: true, editPatients: true, manageTasks: true }, mustChangePassword: true,
    }).firestore();
    await assertFails(getDoc(doc(lockedLegacy, 'patients/test-patient')));
    await assertFails(setDoc(doc(lockedLegacy, 'patients/test-patient/services/locked-service'), {
      name: 'Unauthorized locked service', date: '2026-12-04', createdAt: serverTimestamp(), createdBy: 'locked-legacy',
    }));
    await assertFails(setDoc(doc(lockedLegacy, 'patients/test-patient/costs/locked-cost'), {
      description: 'Unauthorized locked cost', amount: 1, currency: 'EGP', date: '2026-12-04',
      createdAt: serverTimestamp(), createdBy: 'locked-legacy',
    }));
    const manager = env.authenticatedContext('manager', { email: 'manager@example.com', email_verified: true, role: 'manager' }).firestore();
    await assertFails(updateDoc(doc(manager, 'userAccess/staff-2'), { role: 'staff', active: false }));
    await assertFails(setDoc(doc(manager, 'appInvites/unauthorized@example.com'), { email: 'unauthorized@example.com', role: 'staff', active: true }));
    await assertFails(getDoc(doc(manager, 'appInvites/new.member@example.com')));
    await assertSucceeds(setDoc(doc(manager, 'patients/test-patient'), {
      patientName: 'test', phone: '0000000000', injuryType: 'Synthetic test only', createdAt: serverTimestamp(), createdBy: 'manager',
    }));
    const volunteer = env.authenticatedContext('volunteer-1', { email: 'volunteer@example.com', email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(volunteer, 'patients/test-patient')));
    await assertFails(setDoc(doc(volunteer, 'patients/new-patient'), { patientName: 'Not allowed' }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient'), { patientName: 'Unauthorized edit' }));
    await assertFails(deleteDoc(doc(volunteer, 'patients/test-patient')));
    const volunteerRecords = [
      ['attachments/volunteer-file', { name: 'Volunteer file', type: 'Other', dataBase64: 'YQ==', createdAt: serverTimestamp(), createdBy: 'volunteer-1' }],
      ['tasks/volunteer-request', { title: 'New follow-up', status: 'Required', assignedToUid: 'staff-1' }],
      ['interactions/volunteer-note', { channel: 'Phone', outcome: 'Reached patient', createdAt: serverTimestamp(), createdBy: 'volunteer-1' }],
      ['timeline/volunteer-event', { title: 'New event', eventDate: '2026-12-04', createdAt: serverTimestamp(), createdBy: 'volunteer-1' }],
      ['services/volunteer-service', { name: 'New service', date: '2026-12-04', createdAt: serverTimestamp(), createdBy: 'volunteer-1' }],
      ['costs/volunteer-cost', { description: 'New cost', amount: 10, currency: 'EGP', date: '2026-12-04', createdAt: serverTimestamp(), createdBy: 'volunteer-1' }],
    ];
    for (const [path, data] of volunteerRecords) await assertSucceeds(setDoc(doc(volunteer, `patients/test-patient/${path}`), data));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/tasks/volunteer-assigned'), {
      status: 'Contacting', updatedAt: serverTimestamp(), updatedBy: 'volunteer-1',
    }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/timeline/volunteer-event'), { title: 'Changed' }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/services/volunteer-service'), { name: 'Changed' }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/costs/volunteer-cost'), { amount: 99 }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/attachments/volunteer-file'), { name: 'Changed' }));
    await assertFails(updateDoc(doc(volunteer, 'patients/test-patient/interactions/volunteer-note'), { outcome: 'Changed' }));
    for (const [path] of volunteerRecords) await assertFails(deleteDoc(doc(volunteer, `patients/test-patient/${path}`)));
    console.log('PASS: volunteers can add new patient-file records across tabs but cannot edit, delete, create patients, or update assigned tasks');
    const activeMember = env.authenticatedContext('staff-1', { email: 'staff@example.com', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(activeMember, 'passwordResetRequests/staff-1'), {
      uid: 'staff-1', email: 'staff@example.com', name: 'Staff One', status: 'pending', requestedAt: serverTimestamp(),
    }));
    await assertSucceeds(getDocs(collection(primary, 'passwordResetRequests')));
    await assertFails(getDoc(doc(manager, 'passwordResetRequests/staff-1')));
    await assertFails(setDoc(doc(activeMember, 'passwordResetRequests/staff-2'), {
      uid: 'staff-2', email: 'staff2@example.com', name: 'Other Member', status: 'pending', requestedAt: serverTimestamp(),
    }));
    await assertSucceeds(updateDoc(doc(primary, 'passwordResetRequests/staff-1'), {
      status: 'sent', handledAt: serverTimestamp(), handledBy: 'super-admin',
    }));
    await assertSucceeds(updateDoc(doc(activeMember, 'passwordResetRequests/staff-1'), {
      status: 'pending', requestedAt: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(primary, 'teamDirectory/member-to-delete'), {
      uid: 'member-to-delete', email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
    }));
    await assertSucceeds(setDoc(doc(primary, 'userAccess/member-to-delete'), {
      email: 'former.member@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Former Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    await assertSucceeds(setDoc(doc(primary, 'appInvites/former.member@example.com'), {
      email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
      permissions: { viewPatients: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const formerMember = env.authenticatedContext('member-to-delete', {
      email: 'former.member@example.com', email_verified: true, role: 'manager', permissions: { viewPatients: true },
    }).firestore();
    await assertSucceeds(getDoc(doc(formerMember, 'patients/test-patient')));
    const removeBatch = writeBatch(primary);
    removeBatch.set(doc(primary, 'appAccessRevocations/member-to-delete'), {
      uid: 'member-to-delete', email: 'former.member@example.com', removedAt: serverTimestamp(), removedBy: 'super-admin',
    });
    removeBatch.delete(doc(primary, 'userAccess/member-to-delete'));
    removeBatch.delete(doc(primary, 'teamDirectory/member-to-delete'));
    removeBatch.delete(doc(primary, 'appInvites/former.member@example.com'));
    await assertSucceeds(removeBatch.commit());
    await assertFails(getDoc(doc(formerMember, 'patients/test-patient')));
    await assertFails(setDoc(doc(formerMember, 'userAccess/member-to-delete'), {
      email: 'former.member@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Former Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'member-to-delete',
    }));
    await assertSucceeds(setDoc(doc(primary, 'teamDirectory/member-to-delete'), {
      uid: 'member-to-delete', email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
    }));
    await assertSucceeds(setDoc(doc(primary, 'userAccess/member-to-delete'), {
      email: 'former.member@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Former Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    await assertSucceeds(setDoc(doc(primary, 'appInvites/former.member@example.com'), {
      email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
      permissions: { viewPatients: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const repeatDeleteBatch = writeBatch(primary);
    repeatDeleteBatch.set(doc(primary, 'appAccessRevocations/member-to-delete'), {
      uid: 'member-to-delete', email: 'former.member@example.com', removedAt: serverTimestamp(), removedBy: 'super-admin',
    });
    repeatDeleteBatch.delete(doc(primary, 'userAccess/member-to-delete'));
    repeatDeleteBatch.delete(doc(primary, 'teamDirectory/member-to-delete'));
    repeatDeleteBatch.delete(doc(primary, 'appInvites/former.member@example.com'));
    await assertSucceeds(repeatDeleteBatch.commit());
    await assertFails(getDoc(doc(formerMember, 'patients/test-patient')));
    await assertSucceeds(setDoc(doc(primary, 'appInvites/former.member@example.com'), {
      email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
      permissions: { viewPatients: true }, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'super-admin',
    }));
    const restoreBatch = writeBatch(formerMember);
    restoreBatch.delete(doc(formerMember, 'appAccessRevocations/member-to-delete'));
    restoreBatch.set(doc(formerMember, 'userAccess/member-to-delete'), {
      email: 'former.member@example.com', role: 'manager', active: true, permissions: { viewPatients: true },
      name: 'Former Member', phone: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'member-to-delete',
    });
    restoreBatch.set(doc(formerMember, 'teamDirectory/member-to-delete'), {
      uid: 'member-to-delete', email: 'former.member@example.com', name: 'Former Member', phone: '', role: 'manager', active: true,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'member-to-delete',
    });
    await assertSucceeds(restoreBatch.commit());
    await assertSucceeds(getDoc(doc(formerMember, 'patients/test-patient')));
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
    const invalidCompletion = writeBatch(staff), incompleteTask = doc(staff, 'patients/test-patient/tasks/t2');
    const prematureService = doc(collection(staff, 'patients/test-patient/services'));
    const prematureTimeline = doc(collection(staff, 'patients/test-patient/timeline'));
    invalidCompletion.update(incompleteTask, { completionConfirmed: true, completionServiceId: prematureService.id, completionTimelineId: prematureTimeline.id, updatedAt: serverTimestamp(), updatedBy: 'staff-1' });
    invalidCompletion.set(prematureService, { name: 'Premature service', taskId: 't2', createdAt: serverTimestamp(), createdBy: 'staff-1' });
    invalidCompletion.set(prematureTimeline, { title: 'Premature completion', taskId: 't2', createdAt: serverTimestamp(), createdBy: 'staff-1' });
    await assertFails(invalidCompletion.commit());
    console.log('PASS: assigned staff cannot create completion artifacts while the task remains incomplete');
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
      taskId: 't1', createdAt: serverTimestamp(), createdBy: 'staff-1',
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

    console.log('PASS: Super Admin creates email-only app invite; verified matching-email user claims it; mismatched email and arbitrary role are denied');
    console.log('PASS: deleted member and retries with an existing revocation marker stay atomic; stale claims lose access until active email reinvitation');
    console.log('PASS: active members may request password resets; only the Super Admin can list or resolve requests');
    console.log('PASS: users with forced-password-change claims cannot access patient data or create care records');
    console.log('PASS: inactive userAccess profile blocks stale admin claims');
    console.log('PASS: assigned staff completes task with matching service and timeline batch');
    console.log('PASS: staff records task costs and receipts; direct completion without records is denied');
    console.log('PASS: managers can add task-free medical services and costs');
    console.log('PASS: synthetic patient “test” has multiple grouped injury-photo attachments');
    console.log('PASS: staff cannot edit records; Super Admin can edit and delete');
  } finally { await env.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
