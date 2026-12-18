const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} = require('firebase/firestore');

(async () => {
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-wings-for-hope',
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'),
    },
  });
  try {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'patients/p1'), { patientName: 'Jane Doe', archived: false });
      await setDoc(doc(db, 'patients/p1/tasks/t1'), {
        title: 'MRI appointment',
        assignedToUid: 'staff-1',
        status: 'Required',
        contactNotes: '',
        dueAt: null,
      });
      await setDoc(doc(db, 'teamDirectory/staff-1'), {
        uid: 'staff-1', name: 'Staff One', email: 'staff@example.com',
      });
      await setDoc(doc(db, 'appSettings/general'), {
        timeZone: 'UTC', reminderLeadMinutes: 0, overdueRepeatMinutes: 60,
        serviceTypes: ['Imaging'], attachmentTypes: ['Medical report'],
        updatedAt: new Date(), updatedBy: 'admin',
      });
      await setDoc(doc(db, 'appData/sharedPatients'), { records: [], updatedAt: new Date() });
      await setDoc(doc(db, 'users/legacy/appData/patients'), { records: [] });
      for (const [uid, email, role, permissions] of [
        ['staff-1', 'staff@example.com', 'staff', { viewPatients: true }],
        ['settings-admin', 'settings-admin@example.com', 'staff', { viewPatients: true, manageSettings: true }],
        ['legacy', 'legacy@example.com', 'staff', { viewPatients: true }],
        ['editor-1', 'editor@example.com', 'staff', { viewPatients: true, editPatients: true }],
        ['directory-admin', 'directory@example.com', 'staff', { viewPatients: true, manageDirectory: true }],
        ['user-manager', 'user-manager@example.com', 'staff', { viewPatients: true, manageUsers: true }],
      ]) {
        await setDoc(doc(db, `userAccess/${uid}`), {
          email, role, active: true, permissions,
        });
      }
      await setDoc(doc(db, 'teamDirectory/staff-2'), {
        uid: 'staff-2', name: 'Staff Two', email: 'staff2@example.com', role: 'staff', active: true,
      });
      await setDoc(doc(db, 'userAccess/stale-admin'), {
        email: 'stale@example.com', role: 'admin', active: false, permissions: { viewPatients: true },
      });
    });

    const anonymousDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonymousDb, 'patients/p1')));

    const unverifiedDb = testEnv.authenticatedContext('unverified', {
      email: 'unverified@example.com', email_verified: false,
      permissions: { viewPatients: true },
    }).firestore();
    await assertFails(getDoc(doc(unverifiedDb, 'patients/p1')));

    const staffDb = testEnv.authenticatedContext('staff-1', {
      email: 'staff@example.com', email_verified: true,
      permissions: { viewPatients: true },
    }).firestore();
    await assertSucceeds(getDoc(doc(staffDb, 'patients/p1')));
    const auditRef = doc(staffDb, 'recordLogs/audit-staff-test');
    const auditBatch = writeBatch(staffDb);
    auditBatch.update(doc(staffDb, 'patients/p1/tasks/t1'), {
      status: 'Contacting', updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    });
    auditBatch.set(auditRef, {
      patientId: 'p1', recordType: 'task', recordId: 't1', recordPath: 'patients/p1/tasks/t1',
      action: 'UPDATE', changedFields: ['status'], actorUid: 'staff-1',
      actorName: 'Staff One', actorEmail: 'staff@example.com', createdAt: serverTimestamp(), taskId: 't1',
    });
    await assertSucceeds(auditBatch.commit());
    await assertFails(updateDoc(auditRef, { action: 'DELETE' }));
    await assertFails(deleteDoc(auditRef));
    await assertFails(getDoc(doc(staffDb, 'recordLogs/audit-hidden')));
    await assertFails(getDocs(collection(staffDb, 'recordLogs')));

    await assertSucceeds(getDocs(collection(staffDb, 'teamDirectory')));
    await assertSucceeds(getDoc(doc(staffDb, 'patients/p1/tasks/t1')));
    await assertSucceeds(getDoc(doc(staffDb, 'appData/sharedPatients')));
    await assertSucceeds(getDoc(doc(staffDb, 'appSettings/general')));
    await assertFails(updateDoc(doc(staffDb, 'appSettings/general'), {
      timeZone: 'Europe/London', updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    }));
    const settingsAdminDb = testEnv.authenticatedContext('settings-admin', {
      email: 'settings-admin@example.com', email_verified: true,
      permissions: { viewPatients: true, manageSettings: true },
    }).firestore();
    await assertSucceeds(updateDoc(doc(settingsAdminDb, 'appSettings/general'), {
      timeZone: 'America/New_York', updatedAt: serverTimestamp(), updatedBy: 'settings-admin',
    }));
    const userManagerDb = testEnv.authenticatedContext('user-manager', {
      email: 'user-manager@example.com', email_verified: true,
      permissions: { viewPatients: true, manageUsers: true },
    }).firestore();
    await assertFails(setDoc(doc(userManagerDb, 'userAccess/user-manager'), {
      active: true, email: 'user-manager@example.com', role: 'admin',
      permissions: { viewPatients: true, manageUsers: true },
    }));
    await assertFails(updateDoc(doc(userManagerDb, 'userAccess/staff-1'), { role: 'manager', active: true }));
    const legacyOwnerDb = testEnv.authenticatedContext('legacy', {
      email: 'legacy@example.com', email_verified: true,
      permissions: { viewPatients: true },
    }).firestore();
    await assertSucceeds(getDoc(doc(legacyOwnerDb, 'users/legacy/appData/patients')));
    await assertSucceeds(updateDoc(doc(staffDb, 'patients/p1/tasks/t1'), {
      status: 'Contacting', contactNotes: 'Called the patient', dueAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(staffDb, 'patients/p1/tasks/t1'), { assignedToUid: 'another-user' }));
    await assertFails(deleteDoc(doc(staffDb, 'patients/p1/tasks/t1')));

    const editorDb = testEnv.authenticatedContext('editor-1', {
      email: 'editor@example.com', email_verified: true,
      permissions: { viewPatients: true, editPatients: true },
    }).firestore();
    await assertSucceeds(setDoc(doc(editorDb, 'patients/p1/timeline/e1'), {
      title: 'Follow-up', createdBy: 'editor-1', createdAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(editorDb, 'patients/p1/timeline/e1'), { title: 'Changed history' }));
    await assertSucceeds(updateDoc(doc(editorDb, 'patients/p1'), { archived: true }));
    await assertFails(deleteDoc(doc(editorDb, 'patients/p1')));

    const directoryAdminDb = testEnv.authenticatedContext('directory-admin', {
      email: 'directory@example.com', email_verified: true,
      permissions: { viewPatients: true, manageDirectory: true },
    }).firestore();
    await assertSucceeds(setDoc(doc(directoryAdminDb, 'doctors/d1'), { name: 'Dr Example' }));

    const bootstrapDb = testEnv.authenticatedContext('primary-admin', {
      email: 'captintito22@gmail.com', email_verified: true,
    }).firestore();
    await assertSucceeds(getDoc(doc(bootstrapDb, 'recordLogs/audit-staff-test')));
    await assertSucceeds(getDocs(collection(bootstrapDb, 'recordLogs')));
    const auditManagerDb = testEnv.authenticatedContext('audit-manager', {
      email: 'audit-manager@example.com', email_verified: true, role: 'manager',
    }).firestore();
    await assertSucceeds(getDocs(collection(auditManagerDb, 'recordLogs')));
    const auditAdminDb = testEnv.authenticatedContext('audit-admin', {
      email: 'audit-admin@example.com', email_verified: true, role: 'admin',
    }).firestore();
    await assertSucceeds(getDocs(collection(auditAdminDb, 'recordLogs')));
    await assertFails(setDoc(doc(staffDb, 'recordLogs/audit-no-change'), {
      patientId: 'p1', recordType: 'task', recordId: 't1', recordPath: 'patients/p1/tasks/t1',
      action: 'UPDATE', changedFields: ['status'], actorUid: 'staff-1',
      actorName: 'Staff One', actorEmail: 'staff@example.com', createdAt: serverTimestamp(),
    }));
    await assertFails(setDoc(doc(staffDb, 'recordLogs/audit-wrong-actor'), {
      patientId: 'p1', recordType: 'task', recordId: 't1', recordPath: 'patients/p1/tasks/t1',
      action: 'UPDATE', changedFields: ['status'], actorUid: 'another-user',
      actorName: 'Other', actorEmail: 'other@example.com', createdAt: serverTimestamp(),
    }));
    await assertSucceeds(setDoc(doc(bootstrapDb, 'userAccess/staff-2'), {
      email: 'staff2@example.com', role: 'manager', active: true,
      permissions: { viewPatients: true }, name: 'Staff Two', phone: '',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: 'primary-admin',
    }));
    await assertSucceeds(updateDoc(doc(bootstrapDb, 'userAccess/staff-2'), {
      role: 'volunteer', active: false, updatedAt: serverTimestamp(), updatedBy: 'primary-admin',
    }));
    const staleAdminDb = testEnv.authenticatedContext('stale-admin', {
      email: 'stale@example.com', email_verified: true, role: 'admin',
      permissions: { viewPatients: true },
    }).firestore();
    await assertFails(getDoc(doc(staleAdminDb, 'patients/p1')));
    await assertFails(updateDoc(doc(userManagerDb, 'userAccess/staff-1'), { role: 'manager', active: true }));

    const completionBatch = writeBatch(staffDb);
    const taskRef = doc(staffDb, 'patients/p1/tasks/t1');
    const serviceRef = doc(collection(staffDb, 'patients/p1/services'));
    const timelineRef = doc(collection(staffDb, 'patients/p1/timeline'));
    completionBatch.update(taskRef, {
      status: 'Completed', completionConfirmed: true, patientAttendance: 'confirmed',
      completedAt: '2026-12-04', completionOutcome: 'MRI completed', costStatus: 'pending',
      completionServiceId: serviceRef.id, completionTimelineId: timelineRef.id,
      updatedAt: serverTimestamp(), updatedBy: 'staff-1',
    });
    completionBatch.set(serviceRef, {
      name: 'Imaging', date: '2026-12-04', taskId: 't1', createdBy: 'staff-1', createdAt: serverTimestamp(),
    });
    completionBatch.set(timelineRef, {
      title: 'Task completed: MRI appointment', eventDate: '2026-12-04', taskId: 't1',
      createdBy: 'staff-1', createdAt: serverTimestamp(),
    });
    await assertSucceeds(completionBatch.commit());
    await assertFails(updateDoc(doc(staffDb, 'patients/p1/services/' + serviceRef.id), { name: 'Changed' }));
    await assertSucceeds(updateDoc(doc(bootstrapDb, 'patients/p1/services/' + serviceRef.id), {
      name: 'Updated service', updatedAt: serverTimestamp(), updatedBy: 'primary-admin',
    }));
    await assertSucceeds(deleteDoc(doc(bootstrapDb, 'patients/p1/timeline/' + timelineRef.id)));

    console.log('PASS: Spark Super Admin can manage existing app profiles; managers cannot');
    console.log('PASS: inactive app profile overrides stale admin claims');
    console.log('PASS: assigned staff can atomically complete a task and create service/timeline records');
    console.log('PASS: record edits/deletes are restricted to the Super Admin');
    console.log('PASS: anonymous access denied');
    console.log('PASS: unverified email access denied');
    console.log('PASS: legacy patient paths remain compatible');
    console.log('PASS: claims-based staff patient access and team directory read');
    console.log('PASS: staff cannot escalate roles or write authorization profiles directly');
    console.log('PASS: application settings are readable by staff but writable only by settings managers');
    console.log('PASS: assignee may update workflow fields but cannot reassign/delete tasks');
    console.log('PASS: timeline is append-only and patient records archive instead of delete');
    console.log('PASS: directory manager may create a doctor record');
  } finally {
    await testEnv.cleanup();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
