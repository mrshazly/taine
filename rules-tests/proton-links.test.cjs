const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, collection, setDoc, getDocs, updateDoc, deleteDoc, serverTimestamp } = require('firebase/firestore');
(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-wings-proton-links',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'patients/p1'), { patientName: 'Synthetic patient' });
      await setDoc(doc(db, 'userAccess/viewer'), {
        email: 'viewer@example.com', role: 'staff', active: true,
        permissions: { viewPatients: true },
      });
      await setDoc(doc(db, 'userAccess/editor'), {
        email: 'editor@example.com', role: 'manager', active: true,
        permissions: { viewPatients: true },
      });
    });
    const viewer = env.authenticatedContext('viewer', { email: 'viewer@example.com', email_verified: true }).firestore();
    const editor = env.authenticatedContext('editor', { email: 'editor@example.com', email_verified: true }).firestore();
    const noAccess = env.authenticatedContext('outsider', { email: 'outsider@example.com', email_verified: true }).firestore();
    const link = doc(viewer, 'patients/p1/protonLinks/folder1');
    await assertSucceeds(setDoc(link, {
      label: 'Patient folder', url: 'https://drive.proton.me/urls/example',
      createdAt: serverTimestamp(), createdBy: 'viewer',
    }));
    await assertSucceeds(getDocs(collection(viewer, 'patients/p1/protonLinks')));
    await assertFails(updateDoc(doc(viewer, 'patients/p1'), { patientName: 'Unauthorized change' }));
    await assertFails(updateDoc(link, { label: 'Viewer rename' }));
    await assertFails(deleteDoc(link));
    await assertSucceeds(updateDoc(doc(editor, 'patients/p1/protonLinks/folder1'), { label: 'Renamed folder' }));
    await assertFails(updateDoc(doc(editor, 'patients/p1/protonLinks/folder1'), { url: 'https://drive.proton.me/urls/changed' }));
    await assertFails(setDoc(doc(viewer, 'patients/p1/protonLinks/bad-host'), {
      label: 'Not Proton', url: 'https://example.com/file', createdAt: serverTimestamp(), createdBy: 'viewer',
    }));
    await assertFails(setDoc(doc(viewer, 'patients/p1/protonLinks/wrong-owner'), {
      label: 'Wrong creator', url: 'https://drive.proton.me/urls/example', createdAt: serverTimestamp(), createdBy: 'someone-else',
    }));
    await assertFails(setDoc(doc(noAccess, 'patients/p1/protonLinks/denied'), {
      label: 'Denied', url: 'https://drive.proton.me/urls/example', createdAt: serverTimestamp(), createdBy: 'outsider',
    }));
    await assertFails(getDocs(collection(noAccess, 'patients/p1/protonLinks')));
    await assertSucceeds(deleteDoc(doc(editor, 'patients/p1/protonLinks/folder1')));
    console.log('PASS: patient viewers can add/read links; patient editors can rename only the label and remove links; unauthorized edits, deletes, non-Proton URLs, and impersonation are denied');
  } finally { await env.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
