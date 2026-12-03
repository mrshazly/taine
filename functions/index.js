const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { onCall, HttpsError } = require('firebase-functions/v2/https');

initializeApp();
const db = getFirestore();
const auth = getAuth();
const REGION = 'us-central1';
const BOOTSTRAP_ADMIN_EMAIL = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
const PERMISSIONS = ['viewPatients', 'editPatients', 'manageUsers', 'viewReports', 'manageSettings'];
const ALL_PERMISSIONS = Object.fromEntries(PERMISSIONS.map(key => [key, true]));
const BUCKET_NAME = 'wfh-wounds.firebasestorage.app';

function requireUser(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'يجب تسجيل الدخول أولًا.');
  return request.auth;
}
function hasPermission(authContext, permission) {
  return authContext?.token?.mustChangePassword !== true
    && authContext?.token?.permissions?.[permission] === true;
}
function requirePermission(request, permission) {
  const caller = requireUser(request);
  if (!hasPermission(caller, permission)) throw new HttpsError('permission-denied', 'لا تملك الصلاحية المطلوبة.');
  return caller;
}
function validatePermissions(value) {
  if (!Array.isArray(value) || value.some(item => !PERMISSIONS.includes(item))) {
    throw new HttpsError('invalid-argument', 'قائمة الصلاحيات غير صحيحة.');
  }
  const unique = [...new Set(value)];
  if (!unique.includes('viewPatients')) unique.push('viewPatients');
  return Object.fromEntries(PERMISSIONS.map(key => [key, unique.includes(key)]));
}

exports.initializeAdmin = onCall({ region: REGION }, async request => {
  const caller = requireUser(request);
  const email = String(caller.token.email || '').trim().toLowerCase();
  if (!BOOTSTRAP_ADMIN_EMAIL || email !== BOOTSTRAP_ADMIN_EMAIL) {
    throw new HttpsError('permission-denied', 'هذا البريد غير مخوّل لتهيئة الأدمن الأول.');
  }
  if (caller.token.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'تحقق من البريد الإلكتروني أولًا ثم أعد تسجيل الدخول.');
  }

  const lockRef = db.doc('system/bootstrap');
  await db.runTransaction(async tx => {
    const lock = await tx.get(lockRef);
    if (lock.exists && lock.get('adminUid') !== caller.uid) {
      throw new HttpsError('already-exists', 'تم تهيئة الأدمن الأول مسبقًا.');
    }
    if (!lock.exists) tx.create(lockRef, { adminUid: caller.uid, email, createdAt: FieldValue.serverTimestamp() });
  });

  const current = await auth.getUser(caller.uid);
  await auth.setCustomUserClaims(caller.uid, {
    ...(current.customClaims || {}),
    role: 'admin',
    permissions: ALL_PERMISSIONS,
    mustChangePassword: false
  });

  // Move this user's existing patient document to the shared collection on first initialization.
  // The source is retained, so this migration does not delete existing data.
  const sharedRef = db.doc('appData/sharedPatients');
  const oldRef = db.doc(`users/${caller.uid}/appData/patients`);
  const [shared, old] = await Promise.all([sharedRef.get(), oldRef.get()]);
  if (!shared.exists && old.exists) await sharedRef.set(old.data(), { merge: false });
  return { ok: true, migratedLegacyRecords: !shared.exists && old.exists };
});

exports.createStaffAccount = onCall({ region: REGION }, async request => {
  requirePermission(request, 'manageUsers');
  const email = String(request.data?.email || '').trim().toLowerCase();
  const password = String(request.data?.password || '');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'أدخل بريدًا إلكترونيًا صحيحًا.');
  }
  if (password.length < 12) throw new HttpsError('invalid-argument', 'كلمة المرور المؤقتة يجب أن تكون 12 حرفًا على الأقل.');
  if (email === BOOTSTRAP_ADMIN_EMAIL) throw new HttpsError('already-exists', 'هذا البريد محجوز لحساب الأدمن الأساسي.');
  const permissions = validatePermissions(request.data?.permissions);
  try {
    const user = await auth.createUser({ email, password, emailVerified: false, disabled: false });
    await auth.setCustomUserClaims(user.uid, { role: 'staff', permissions, mustChangePassword: true });
    return { uid: user.uid, email: user.email };
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'هذا البريد مسجل بالفعل.');
    throw new HttpsError('internal', 'تعذر إنشاء حساب الموظف.');
  }
});

exports.listStaffAccounts = onCall({ region: REGION }, async request => {
  requirePermission(request, 'manageUsers');
  const accounts = [];
  let pageToken;
  do {
    const result = await auth.listUsers(1000, pageToken);
    for (const user of result.users) {
      if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) continue;
      accounts.push({
        uid: user.uid,
        email: user.email || '',
        disabled: user.disabled,
        permissions: user.customClaims?.permissions || {}
      });
    }
    pageToken = result.pageToken;
  } while (pageToken);
  return { accounts };
});

exports.updateStaffAccount = onCall({ region: REGION }, async request => {
  requirePermission(request, 'manageUsers');
  const uid = String(request.data?.uid || '');
  if (!uid) throw new HttpsError('invalid-argument', 'معرّف المستخدم غير موجود.');
  const target = await auth.getUser(uid);
  if (target.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL || uid === request.auth.uid) {
    throw new HttpsError('failed-precondition', 'لا يمكن تغيير حساب الأدمن الأساسي أو حسابك الحالي من هذه الشاشة.');
  }
  const customClaims = { ...(target.customClaims || {}), role: 'staff' };
  if (Object.prototype.hasOwnProperty.call(request.data || {}, 'permissions')) {
    customClaims.permissions = validatePermissions(request.data.permissions);
  }
  await auth.setCustomUserClaims(uid, customClaims);
  if (typeof request.data?.disabled === 'boolean') {
    await auth.updateUser(uid, { disabled: request.data.disabled });
    if (request.data.disabled) await auth.revokeRefreshTokens(uid);
  }
  return { ok: true };
});

exports.completeForcedPasswordChange = onCall({ region: REGION }, async request => {
  const caller = requireUser(request);
  const password = String(request.data?.newPassword || '');
  if (password.length < 12) throw new HttpsError('invalid-argument', 'كلمة المرور الجديدة يجب أن تكون 12 حرفًا على الأقل.');
  const user = await auth.getUser(caller.uid);
  if (user.customClaims?.mustChangePassword !== true) throw new HttpsError('failed-precondition', 'لا يوجد تغيير كلمة مرور معلّق لهذا الحساب.');
  // Change the password with Admin SDK before clearing the server-enforced access lock.
  await auth.updateUser(caller.uid, { password });
  await auth.setCustomUserClaims(caller.uid, { ...(user.customClaims || {}), mustChangePassword: false });
  return { ok: true };
});

exports.getInvoiceUrl = onCall({ region: REGION }, async request => {
  requirePermission(request, 'viewPatients');
  const path = String(request.data?.path || '');
  if (!path.startsWith('patient-invoices/') || path.includes('..') || path.split('/').length !== 4) {
    throw new HttpsError('invalid-argument', 'مسار الفاتورة غير صحيح.');
  }
  const bucket = getStorage().bucket(BUCKET_NAME);
  const file = bucket.file(path);
  const [exists] = await file.exists();
  if (!exists) throw new HttpsError('not-found', 'ملف الفاتورة غير موجود.');
  const [url] = await file.getSignedUrl({ action: 'read', expires: Date.now() + 2 * 60 * 1000 });
  return { url };
});
