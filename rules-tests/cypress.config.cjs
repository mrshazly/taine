const { defineConfig } = require('cypress');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, Timestamp } = require('firebase/firestore');
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
const admin = require('firebase-admin');
const adminApp = admin.apps.find(app => app.name === 'cypress-e2e')
  || admin.initializeApp({ projectId: 'demo-wfh-wounds' }, 'cypress-e2e');

const projectId = 'demo-wfh-wounds';
const rulesPath = path.join(__dirname, '..', 'firestore.rules');

module.exports = defineConfig({
  e2e: {
    baseUrl: 'http://127.0.0.1:5000',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: false,
    video: false,
    defaultCommandTimeout: 12000,
    setupNodeEvents(on) {
      on('task', {
        async seedE2EData() {
          const email = 'cypress-manager@example.test';
          const password = 'Cypress-Test-Password-2026!';
          const account = await admin.auth(adminApp).createUser({ email, password, emailVerified: true });
          const env = await initializeTestEnvironment({
            projectId,
            firestore: { rules: fs.readFileSync(rulesPath, 'utf8'), host: '127.0.0.1', port: 8080 },
          });
          try {
            await env.clearFirestore();
            await env.withSecurityRulesDisabled(async context => {
              const db = context.firestore();
              const now = Timestamp.now();
              await setDoc(doc(db, `userAccess/${account.uid}`), {
                email, role: 'manager', active: true,
                permissions: { viewPatients: true, editPatients: true, manageTasks: true },
              });
              const oldPatientTimestamp = Timestamp.fromDate(new Date('2026-01-15T12:00:00.000Z'));
              await setDoc(doc(db, 'patients/cypress-patient-001'), {
                patientName: 'Cypress Test Patient Alpha', patientCode: '26001', phone: '+1-555-0100', status: 'Active',
                injuryType: 'Original test injury', legacyReference: 'keep-this-field',
                createdAt: oldPatientTimestamp, updatedAt: oldPatientTimestamp,
              });
              await setDoc(doc(db, 'patients/cypress-patient-002'), {
                patientName: 'Cypress Pagination Patient 002', patientCode: '26002', status: 'Active',
                createdAt: now, updatedAt: now,
              });
              const dueAt = Timestamp.fromDate(new Date('2026-12-20T12:00:00.000Z'));
              for (let i = 1; i <= 55; i++) {
                const id = `task-${String(i).padStart(3, '0')}`;
                const patientId = i <= 40 ? 'cypress-patient-001' : 'cypress-patient-002';
                await setDoc(doc(db, `patients/${patientId}/tasks/${id}`), {
                  title: `Pagination Task ${String(i).padStart(3, '0')}`,
                  status: 'Required', assignedToUid: account.uid, assignedToName: 'Cypress Manager',
                  dueAt, createdAt: now, updatedAt: now, createdBy: account.uid,
                });
              }
              for (const [id, uploaded] of [['drive-status-yes', true], ['drive-status-no', false]]) {
                await setDoc(doc(db, 'patients/cypress-patient-001/costs/' + id), {
                  description: `Drive Status Test ${uploaded ? 'Yes' : 'No'}`, purpose: 'Cypress Drive Status filter fixture',
                  amount: 0, currency: 'EGP', date: '2026-12-09', evidenceType: '', attachmentId: null,
                  evidenceAttachments: [], requestType: 'medical_service', requestStatus: 'success',
                  reportUploadedToProtonDrive: uploaded, receiptStatus: 'optional', createdAt: now, updatedAt: now,
                });
              }
            });
          } finally {
            await env.cleanup();
          }
          return { email, password };
        },
        async readE2EPatient({ id }) {
          const snapshot = await admin.firestore(adminApp).doc(`patients/${id}`).get();
          if (!snapshot.exists) return null;
          const data = snapshot.data();
          return {
            patientName: data.patientName || '', phone: data.phone || '', status: data.status || '',
            injuryType: data.injuryType || '', legacyReference: data.legacyReference || '',
            updatedAt: data.updatedAt?.toDate?.().toISOString() || null,
          };
        },
      });
    },
  },
});
