// Node tests for the CareBridge demo layer + built index.html checks.
// Run: node white-label/tests/demo.test.mjs
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const layerSrc = fs.readFileSync(path.join(root, 'demo-layer.js'), 'utf8');

// --- static checks: neutral branding, no real backend ---
for (const bad of ['Wings for Hope', 'wingsforhope', 'AppCreator', 'captintito', 'wfh-wounds',
                   'gstatic.com/firebasejs', 'firestore.googleapis', 'identitytoolkit', '@gmail.com']) {
  assert.ok(!html.toLowerCase().includes(bad.toLowerCase()), `index.html must not contain ${bad}`);
  assert.ok(!layerSrc.toLowerCase().includes(bad.toLowerCase()), `demo-layer.js must not contain ${bad}`);
}
assert.ok(html.includes('CareBridge — UI/UX Mockup'), 'title/branding');
assert.ok(html.includes('UI/UX MOCKUP — fake data'), 'mockup badge');
assert.ok(html.includes('demo@carebridge.example') && html.includes('demo1234'), 'demo login shown');
assert.ok(html.includes('id="demoSignIn"'), 'one-click demo sign-in');
assert.ok(html.includes('id="resetDemoDataLogin"') && html.includes('id="resetDemoData"'), 'reset buttons');

// --- syntax check of every inline script ---
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.ok(scripts.length >= 2, 'inline scripts present');
for (const src of scripts) new vm.Script(src); // throws on syntax error
new vm.Script(layerSrc);

// --- runtime: localStorage shim + load layer ---
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};
vm.runInThisContext(layerSrc);
const { firebase, carebridgeDemo } = globalThis;
const db = firebase.firestore();
const auth = firebase.auth();

// seed counts
assert.equal((await db.collection('patients').get()).size, 8, '8 fake patients');
assert.equal((await db.collection('doctors').get()).size, 3, '3 fake doctors');
assert.equal((await db.collection('centers').get()).size, 2, '2 fake centers');
const p1 = await db.collection('patients').doc('26001').get();
assert.ok(p1.exists && p1.data().patientName.includes('(demo)'));
assert.ok(p1.data().createdAt.toDate() instanceof Date, 'timestamps revive toDate()');
const tasks = await db.collection('patients').doc('26001').collection('tasks').get();
assert.equal(tasks.size, 2, 'seed tasks');
assert.ok(tasks.docs[0].data().dueAt.toDate() instanceof Date, 'task dueAt toDate()');
for (const sub of ['services', 'costs', 'timeline', 'interactions', 'protonLinks']) {
  assert.ok((await db.collection('patients').doc('26001').collection(sub).get()).size >= 1, `seed ${sub}`);
}

// auth: wrong password rejected, demo login works, sign out
await assert.rejects(() => auth.signInWithEmailAndPassword('demo@carebridge.example', 'wrong'));
const cred = await carebridgeDemo.signIn();
assert.equal(cred.user.email, 'demo@carebridge.example');
assert.equal(cred.user.emailVerified, true);
assert.deepEqual((await cred.user.getIdTokenResult()).claims, {});

// patient add / edit / delete (same calls the UI makes)
const ref = db.collection('patients').doc('26999');
await ref.set({ patientName: 'Test Patient (demo)', patientCode: '26999', status: 'New',
                createdAt: firebase.firestore.FieldValue.serverTimestamp() });
assert.equal((await db.collection('patients').get()).size, 9, 'patient added');
await ref.update({ status: 'In Treatment' });
assert.equal((await ref.get()).data().status, 'In Treatment', 'patient edited');
assert.ok((await ref.get()).data().createdAt.toDate() instanceof Date, 'serverTimestamp resolved');
await ref.delete();
assert.equal((await db.collection('patients').get()).size, 8, 'patient deleted');
await assert.rejects(() => ref.update({ status: 'x' }), /No document/, 'update missing doc rejects');

// task add via batch + audit-style write, where/orderBy/limit/startAfter
const tref = db.collection('patients').doc('26002').collection('tasks').doc();
const batch = db.batch();
batch.set(tref, { title: 'Demo task', status: 'In Progress', assignedToUid: 'demo-coord',
                  dueAt: firebase.firestore.Timestamp.fromDate(new Date()), createdAt: firebase.firestore.FieldValue.serverTimestamp() });
batch.set(db.collection('recordLogs').doc(), { recordType: 'task', action: 'CREATE', createdAt: firebase.firestore.FieldValue.serverTimestamp() });
await batch.commit();
const mine = await db.collection('patients').doc('26002').collection('tasks')
  .where('assignedToUid', '==', 'demo-coord')
  .orderBy(firebase.firestore.FieldPath.documentId()).limit(10).get();
assert.ok(mine.size >= 1 && mine.docs.some(d => d.id === tref.id), 'where/orderBy/limit query');
const page1 = await db.collection('patients').orderBy(firebase.firestore.FieldPath.documentId()).limit(3).get();
const page2 = await db.collection('patients').orderBy(firebase.firestore.FieldPath.documentId()).limit(3).startAfter(page1.docs[2]).get();
assert.equal(page1.docs[0].id, '26001'); assert.equal(page2.docs[0].id, '26004', 'pagination startAfter');

// transaction (patient-code allocation path)
await db.runTransaction(async tx => {
  const snap = await tx.get(db.collection('patients').doc('26001'));
  assert.ok(snap.exists);
});

// persistence across "reload": data is in localStorage
assert.ok(store.get('carebridgeDemoDBv1').includes('Demo task'), 'persisted to localStorage');

// reset restores seed and drops local changes
carebridgeDemo.reset();
assert.equal((await db.collection('patients').get()).size, 8, 'reset patients');
const afterReset = await db.collection('patients').doc('26002').collection('tasks').get();
assert.ok(!afterReset.docs.some(d => d.data().title === 'Demo task'), 'reset drops added task');

await auth.signOut();
assert.equal(auth.currentUser, null);
console.log('ALL DEMO TESTS PASSED');
