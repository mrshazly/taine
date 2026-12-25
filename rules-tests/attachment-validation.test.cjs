const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, serverTimestamp } = require('firebase/firestore');

// Attachments must be images or PDF only: allowlisted mimeType plus a
// base64 payload whose file signature matches the declared type.
(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-wings-attachment-validation',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
  try {
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await setDoc(doc(db, 'patients/p1'), { patientName: 'Synthetic patient' });
      await setDoc(doc(db, 'userAccess/editor'), {
        email: 'editor@example.com', role: 'manager', active: true,
        permissions: { viewPatients: true },
      });
    });
    const editor = env.authenticatedContext('editor', { email: 'editor@example.com', email_verified: true }).firestore();
    const base = { name: 'File', type: 'Medical report', createdAt: serverTimestamp(), createdBy: 'editor' };
    const add = (id, data) => setDoc(doc(editor, `patients/p1/attachments/${id}`), { ...base, ...data });

    // Valid image / PDF payloads (real file signatures).
    await assertSucceeds(add('jpeg', { mimeType: 'image/jpeg', size: 6, dataBase64: '/9j/4AAQ' }));
    await assertSucceeds(add('png', { mimeType: 'image/png', size: 8, dataBase64: 'iVBORw0KGgo=' }));
    await assertSucceeds(add('pdf', { mimeType: 'application/pdf', size: 9, dataBase64: 'JVBERi0xLjcK' }));
    await assertSucceeds(add('grouped', {
      mimeType: 'image/jpeg', size: 6, dataBase64: '/9j/4AAQ',
      groupId: 'group-1', groupName: 'Injury photos', createdByName: 'Editor',
    }));

    // Dangerous / unsupported types are rejected even with a matching name.
    const svg = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
    const html = Buffer.from('<html><script>alert(1)</script></html>').toString('base64');
    await assertFails(add('svg', { mimeType: 'image/svg+xml', size: 29, dataBase64: svg }));
    await assertFails(add('html', { mimeType: 'text/html', size: 38, dataBase64: html }));
    await assertFails(add('docx', {
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 4, dataBase64: 'UEsDBA==',
    }));
    await assertFails(add('octet', { mimeType: 'application/octet-stream', size: 6, dataBase64: '/9j/4AAQ' }));

    // Spoofed mimeType: payload signature does not match the declared type.
    await assertFails(add('html-as-jpeg', { mimeType: 'image/jpeg', size: 38, dataBase64: html }));
    await assertFails(add('svg-as-png', { mimeType: 'image/png', size: 29, dataBase64: svg }));
    await assertFails(add('jpeg-as-pdf', { mimeType: 'application/pdf', size: 6, dataBase64: '/9j/4AAQ' }));

    // Shape limits.
    await assertFails(add('no-mime', { size: 6, dataBase64: '/9j/4AAQ' }));
    await assertFails(add('extra-field', { mimeType: 'image/jpeg', size: 6, dataBase64: '/9j/4AAQ', html: '<b>x</b>' }));
    await assertFails(add('oversize', { mimeType: 'image/jpeg', size: 512001, dataBase64: '/9j/4AAQ' }));
    await assertFails(add('zero-size', { mimeType: 'image/jpeg', size: 0, dataBase64: '/9j/4AAQ' }));

    console.log('PASS: attachment create accepts signed image/PDF payloads and rejects SVG, HTML, Office, octet-stream, spoofed signatures, extra fields, and oversize files');
  } finally { await env.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
