const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { onCall, HttpsError } = require('firebase-functions/v2/https');

initializeApp();
const db = getFirestore();
const auth = getAuth();
const REGION = 'us-central1';
const BOOTSTRAP_ADMIN_EMAIL = String(process.env.BOOTSTRAP_ADMIN_EMAIL || 'captintito22@gmail.com').trim().toLowerCase();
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

function requireSuperAdmin(request) {
  const caller = requireUser(request);
  const email = String(caller.token.email || '').trim().toLowerCase();
  if (!BOOTSTRAP_ADMIN_EMAIL || email !== BOOTSTRAP_ADMIN_EMAIL
      || caller.token.email_verified !== true || caller.token.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Only the verified primary administrator may manage staff accounts.');
  }
  return caller;
}

function validateStaffRole(value) {
  const role = String(value || 'staff').trim().toLowerCase();
  if (!['staff', 'manager', 'volunteer'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Choose Staff, Manager, or Volunteer.');
  }
  return role;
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
  requireSuperAdmin(request);
  const email = String(request.data?.email || '').trim().toLowerCase();
  const password = String(request.data?.password || '');
  const name = String(request.data?.name || '').trim();
  const phone = String(request.data?.phone || '').trim();
  const role = validateStaffRole(request.data?.role);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  }
  if (password.length < 12) throw new HttpsError('invalid-argument', 'Temporary password must be at least 12 characters.');
  if (!name || name.length > 120 || phone.length > 40) throw new HttpsError('invalid-argument', 'Enter a valid name and phone number.');
  if (email === BOOTSTRAP_ADMIN_EMAIL) throw new HttpsError('already-exists', 'The primary administrator account is reserved.');
  const permissions = validatePermissions(request.data?.permissions || ['viewPatients']);
  let user;
  try {
    user = await auth.createUser({ email, password, displayName: name, emailVerified: false, disabled: false });
    await auth.setCustomUserClaims(user.uid, { role, permissions, mustChangePassword: true });
    const batch = db.batch();
    batch.set(db.doc(`userAccess/${user.uid}`), {
      active: true, email, role, permissions,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    batch.set(db.doc(`teamDirectory/${user.uid}`), {
      uid: user.uid, name, email, phone, role, active: true,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();
    return { uid: user.uid, email, name, role };
  } catch (error) {
    if (user) {
      await auth.deleteUser(user.uid).catch(() => {});
      const batch = db.batch();
      batch.delete(db.doc(`userAccess/${user.uid}`));
      batch.delete(db.doc(`teamDirectory/${user.uid}`));
      await batch.commit().catch(() => {});
    }
    if (error instanceof HttpsError) throw error;
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'This email is already registered.');
    throw new HttpsError('internal', 'Could not create the staff account and profile.');
  }
});

exports.listStaffAccounts = onCall({ region: REGION }, async request => {
  requireSuperAdmin(request);
  const users = [];
  let pageToken;
  do {
    const result = await auth.listUsers(1000, pageToken);
    users.push(...result.users.filter(user => user.email?.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL));
    pageToken = result.pageToken;
  } while (pageToken);

  const accounts = [];
  for (let offset = 0; offset < users.length; offset += 400) {
    const page = users.slice(offset, offset + 400);
    const refs = page.flatMap(user => [db.doc(`userAccess/${user.uid}`), db.doc(`teamDirectory/${user.uid}`)]);
    const docs = refs.length ? await db.getAll(...refs) : [];
    for (let i = 0; i < page.length; i += 1) {
      const access = docs[i * 2]?.exists ? docs[i * 2].data() : {};
      const team = docs[i * 2 + 1]?.exists ? docs[i * 2 + 1].data() : {};
      accounts.push({
        uid: page[i].uid,
        email: page[i].email || '',
        name: team.name || page[i].displayName || '',
        phone: team.phone || '',
        role: access.role || page[i].customClaims?.role || 'staff',
        disabled: page[i].disabled,
        permissions: access.permissions || page[i].customClaims?.permissions || {}
      });
    }
  }
  return { accounts };
});

exports.updateStaffAccount = onCall({ region: REGION }, async request => {
  const caller = requireSuperAdmin(request);
  const uid = String(request.data?.uid || '').trim();
  if (!uid) throw new HttpsError('invalid-argument', 'User ID is required.');
  if (uid === caller.uid) throw new HttpsError('failed-precondition', 'The primary administrator account cannot be changed here.');
  const target = await auth.getUser(uid);
  if (target.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    throw new HttpsError('failed-precondition', 'The primary administrator account is protected.');
  }

  const accessRef = db.doc(`userAccess/${uid}`);
  const teamRef = db.doc(`teamDirectory/${uid}`);
  const [accessSnap, teamSnap] = await Promise.all([accessRef.get(), teamRef.get()]);
  const access = accessSnap.exists ? accessSnap.data() : {};
  const team = teamSnap.exists ? teamSnap.data() : {};
  const role = Object.prototype.hasOwnProperty.call(request.data || {}, 'role')
    ? validateStaffRole(request.data.role)
    : validateStaffRole(access.role || target.customClaims?.role);
  const name = Object.prototype.hasOwnProperty.call(request.data || {}, 'name')
    ? String(request.data.name || '').trim() : String(team.name || target.displayName || '').trim();
  const phone = Object.prototype.hasOwnProperty.call(request.data || {}, 'phone')
    ? String(request.data.phone || '').trim() : String(team.phone || '').trim();
  const email = Object.prototype.hasOwnProperty.call(request.data || {}, 'email')
    ? String(request.data.email || '').trim().toLowerCase() : String(target.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email === BOOTSTRAP_ADMIN_EMAIL) {
    throw new HttpsError('invalid-argument', 'Enter a valid non-administrator email address.');
  }
  if (!name || name.length > 120 || phone.length > 40) throw new HttpsError('invalid-argument', 'Enter a valid name and phone number.');
  const permissions = Object.prototype.hasOwnProperty.call(request.data || {}, 'permissions')
    ? validatePermissions(request.data.permissions)
    : (access.permissions || target.customClaims?.permissions || validatePermissions(['viewPatients']));
  const claims = { ...(target.customClaims || {}), role, permissions };
  const authUpdate = { displayName: name };
  const emailChanged = email !== target.email;
  if (emailChanged) {
    authUpdate.email = email;
    authUpdate.emailVerified = false;
  }
  if (typeof request.data?.disabled === 'boolean') authUpdate.disabled = request.data.disabled;

  try {
    await auth.updateUser(uid, authUpdate);
    await auth.setCustomUserClaims(uid, claims);
    if (request.data?.disabled === true || emailChanged) await auth.revokeRefreshTokens(uid);
    const isActive = request.data?.disabled === true ? false : request.data?.disabled === false ? true : access.active !== false;
    const batch = db.batch();
    batch.set(accessRef, {
      ...access, active: isActive, email, role, permissions,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid
    }, { merge: true });
    batch.set(teamRef, {
      ...team, uid, name, email, phone, role, active: isActive,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid
    }, { merge: true });
    await batch.commit();
  } catch (error) {
    if (error.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'That email is already in use.');
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', 'The account update may be partially applied; refresh the account list and verify the profile before retrying.');
  }
  return { ok: true, email, role };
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
