/* CareBridge white-label DEMO data layer.
   Fully local: implements the small Firebase-compat surface the UI uses
   (auth + firestore-style collections) on top of localStorage.
   No network calls, no real Firebase project, invented demo data only. */
(function (global) {
  'use strict';
  var DB_KEY = 'carebridgeDemoDBv1';
  var SESSION_KEY = 'carebridgeDemoSession';
  var DEMO_EMAIL = 'demo@carebridge.example';
  var DEMO_PASSWORD = 'demo1234';
  var DEMO_UID = 'demo-admin';

  function day(offset) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); return d; }
  function isoDay(offset) { return day(offset).toISOString().slice(0, 10); }
  function ts(offsetDays) { return { __cbTs: day(offsetDays).getTime() }; }

  function seed() {
    var docs = {};
    function put(path, data) { docs[path] = data; }
    var admin = DEMO_UID;
    // Team (fake) so task assignment / staff lists work.
    [
      ['teamDirectory/demo-nurse', { uid: 'demo-nurse', name: 'Sara Nasser (demo)', email: 'sara@carebridge.example', phone: '0100 555 0101', role: 'manager', active: true }],
      ['teamDirectory/demo-coord', { uid: 'demo-coord', name: 'Omar Adel (demo)', email: 'omar@carebridge.example', phone: '0100 555 0102', role: 'staff', active: true, permissions: { viewPatients: true, editPatients: true, manageTasks: true } }],
      ['teamDirectory/demo-vol', { uid: 'demo-vol', name: 'Lina Samy (demo)', email: 'lina@carebridge.example', phone: '0100 555 0103', role: 'volunteer', active: true }]
    ].forEach(function (e) { put(e[0], Object.assign({ createdAt: ts(-40), updatedAt: ts(-2) }, e[1])); });
    put('userAccess/demo-nurse', { uid: 'demo-nurse', name: 'Sara Nasser (demo)', email: 'sara@carebridge.example', phone: '0100 555 0101', role: 'manager', active: true, createdAt: ts(-40), updatedAt: ts(-2) });
    put('userAccess/demo-coord', { uid: 'demo-coord', name: 'Omar Adel (demo)', email: 'omar@carebridge.example', phone: '0100 555 0102', role: 'staff', active: true, permissions: { viewPatients: true, editPatients: true, manageTasks: true }, createdAt: ts(-38), updatedAt: ts(-2) });
    put('appSettings/general', { timeZone: 'Africa/Cairo', reminderLeadMinutes: 60, overdueRepeatMinutes: 240, serviceTypes: ['Imaging', 'Laboratory test', 'Wound care', 'Specialist consultation', 'Surgery', 'Medical transport', 'Other'], attachmentTypes: ['Birth certificate', 'Medical report', 'X-ray / scan', 'Laboratory test', 'Travel document', 'Referral document', 'Injuries photos', 'Others'] });

    // Doctors (fake)
    [
      ['doctors/doc-1', { name: 'Dr. Hany Khalil (demo)', specialty: 'Surgery', email: 'hany@carebridge.example', address: '12 Nile Corniche, Cairo (demo address)', phones: [{ label: 'Phone', number: '0100 555 0201' }, { label: 'WhatsApp', number: '0100 555 0201' }], phone: '0100 555 0201', notes: 'Demo orthopedic surgeon. Clinic days: Sun / Tue / Thu.', googleLocationUrl: '' }],
      ['doctors/doc-2', { name: 'Dr. Mariam Fouad (demo)', specialty: 'Wound care', email: 'mariam@carebridge.example', address: '4 Palm Street, Giza (demo address)', phones: [{ label: 'Phone', number: '0100 555 0202' }], phone: '0100 555 0202', notes: 'Demo wound-care specialist.', googleLocationUrl: '' }],
      ['doctors/doc-3', { name: 'Dr. Karim Nabil (demo)', specialty: 'Specialist consultation', email: 'karim@carebridge.example', address: '88 Harbor Road, Alexandria (demo address)', phones: [{ label: 'Phone', number: '0100 555 0203' }, { label: 'Smart wallet', number: '0100 555 0203' }], phone: '0100 555 0203', notes: 'Demo rehabilitation consultant.', googleLocationUrl: '' }]
    ].forEach(function (e) { put(e[0], Object.assign({ createdAt: ts(-35), updatedAt: ts(-3), createdBy: admin, updatedBy: admin }, e[1])); });

    // Centers (fake)
    [
      ['centers/center-1', { name: 'Riverbend Medical Center (demo)', services: 'Surgery', email: 'care@riverbend.example', address: '1 Riverbend Avenue, Cairo (demo address)', phones: [{ label: 'Phone', number: '0100 555 0301' }], phone: '0100 555 0301', notes: 'Demo center: surgery, imaging, inpatient beds.', googleLocationUrl: '' }],
      ['centers/center-2', { name: 'Sunrise Rehabilitation Clinic (demo)', services: 'Wound care', email: 'hello@sunrise-rehab.example', address: '9 Sunrise Square, Giza (demo address)', phones: [{ label: 'Phone', number: '0100 555 0302' }, { label: 'WhatsApp', number: '0100 555 0302' }], phone: '0100 555 0302', notes: 'Demo clinic: wound care and physiotherapy.', googleLocationUrl: '' }]
    ].forEach(function (e) { put(e[0], Object.assign({ createdAt: ts(-35), updatedAt: ts(-3), createdBy: admin, updatedBy: admin }, e[1])); });

    // Patients (all invented)
    var patients = [
      { code: '26001', name: 'Ahmed Samir (demo)', status: 'In Treatment', injuryType: 'Leg Amputation', injury: -210, dob: '1994-03-14', phone: '0100 555 1001', diagnosis: 'Below-knee amputation, healing well. Demo diagnosis text.', recommendation: 'Weekly wound review; prosthetic assessment in 4 weeks.', passport: true, uploaded: true, companions: [{ name: 'Mona Samir (demo)', relation: 'Sister', hasPassport: true, passportUploadedToDrive: true }] },
      { code: '26002', name: 'Fatma Adel (demo)', status: 'Under Assessment', injuryType: 'Arm Amputation', injury: -96, dob: '2001-07-02', phone: '0100 555 1002', diagnosis: 'Forearm amputation; stump pain under review. Demo diagnosis text.', recommendation: 'Pain clinic referral and imaging.', passport: true, uploaded: false, companions: [{ name: 'Hossam Adel (demo)', relation: 'Brother', hasPassport: false, passportUploadedToDrive: false }] },
      { code: '26003', name: 'Youssef Nader (demo)', status: 'Treatment Planned', injuryType: 'Spinal injury', injury: -150, dob: '1988-11-25', phone: '0100 555 1003', diagnosis: 'Lumbar spinal injury with partial mobility. Demo diagnosis text.', recommendation: 'Rehabilitation program, 3 sessions per week.', passport: false, uploaded: false, companions: [] },
      { code: '26004', name: 'Nour El Din (demo)', status: 'Follow-up Required', injuryType: 'Multiple injuries', injury: -64, dob: '2012-05-19', phone: '0100 555 1004', diagnosis: 'Multiple fractures, recovering. Demo diagnosis text.', recommendation: 'Follow-up X-ray and cast check next week.', passport: true, uploaded: true, companions: [{ name: 'Rania El Din (demo)', relation: 'Mother', hasPassport: true, passportUploadedToDrive: false }] },
      { code: '26005', name: 'Khaled Mansour (demo)', status: 'Travel for Treatment', injuryType: 'Other injuries', injury: -300, dob: '1979-01-30', phone: '0100 555 1005', diagnosis: 'Severe burn injury, grafting planned abroad. Demo diagnosis text.', recommendation: 'Travel documents and medical escort to arrange.', passport: true, uploaded: true, companions: [{ name: 'Dina Mansour (demo)', relation: 'Sister', hasPassport: true, passportUploadedToDrive: true }] },
      { code: '26006', name: 'Salma Ibrahim (demo)', status: 'New', injuryType: 'Leg Amputation', injury: -12, dob: '1999-09-08', phone: '0100 555 1006', diagnosis: 'Recent above-knee amputation. Demo diagnosis text.', recommendation: 'Initial assessment and wound-care plan.', passport: false, uploaded: false, companions: [] },
      { code: '26007', name: 'Tarek Aziz (demo)', status: 'Recovered', injuryType: 'Arm Amputation', injury: -420, dob: '1991-12-03', phone: '0100 555 1007', diagnosis: 'Upper-arm amputation, prosthesis fitted. Demo diagnosis text.', recommendation: 'Annual prosthesis review.', passport: true, uploaded: true, companions: [] },
      { code: '26008', name: 'Huda Kamal (demo)', status: 'In Treatment', injuryType: 'Multiple injuries', injury: -45, dob: '2005-04-27', phone: '0100 555 1008', diagnosis: 'Shrapnel wounds to leg and shoulder. Demo diagnosis text.', recommendation: 'Dressing changes every 48 hours; physio referral.', passport: true, uploaded: false, companions: [{ name: 'Amr Kamal (demo)', relation: 'Father', hasPassport: true, passportUploadedToDrive: true }] }
    ];
    patients.forEach(function (p, i) {
      put('patients/' + p.code, {
        patientName: p.name, patientCode: p.code, status: p.status, injuryType: p.injuryType,
        injuryDate: isoDay(p.injury), dateOfBirth: p.dob, email: '',
        phones: [{ label: 'Phone', number: p.phone }, { label: 'WhatsApp', number: p.phone }],
        phone: p.phone, diagnosis: p.diagnosis, recommendation: p.recommendation,
        hasPassport: p.passport, passportUploadedToDrive: p.uploaded,
        companions: p.companions, companionCount: p.companions.length,
        googleLocationUrl: '', archived: false,
        createdAt: ts(-30 + i * 3), updatedAt: ts(-1 - (i % 5)), createdBy: admin, updatedBy: admin
      });
    });

    // Tasks / follow-ups (fake), mixed due dates incl. overdue + due today
    var tasks = [
      ['26001', 'task-1', 'Book prosthetic assessment', 'Specialist consultation', 'demo-nurse', 'Sara Nasser (demo)', 2, 'In Progress', 'doc-3', 'Dr. Karim Nabil (demo)', 'center-2', 'Sunrise Rehabilitation Clinic (demo)'],
      ['26001', 'task-2', 'Weekly wound review call', 'Wound care', 'demo-coord', 'Omar Adel (demo)', 0, 'Waiting for Patient', 'doc-2', 'Dr. Mariam Fouad (demo)', '', ''],
      ['26002', 'task-3', 'Send imaging request to center', 'Imaging', 'demo-coord', 'Omar Adel (demo)', -3, 'In Progress', 'doc-1', 'Dr. Hany Khalil (demo)', 'center-1', 'Riverbend Medical Center (demo)'],
      ['26003', 'task-4', 'Confirm rehab session schedule', 'Other', 'demo-nurse', 'Sara Nasser (demo)', 5, 'Waiting for Medical Center', '', '', 'center-2', 'Sunrise Rehabilitation Clinic (demo)'],
      ['26004', 'task-5', 'Follow-up X-ray appointment', 'Imaging', 'demo-coord', 'Omar Adel (demo)', 7, 'In Progress', 'doc-1', 'Dr. Hany Khalil (demo)', 'center-1', 'Riverbend Medical Center (demo)'],
      ['26005', 'task-6', 'Arrange medical escort for travel', 'Medical transport', 'demo-nurse', 'Sara Nasser (demo)', 10, 'Waiting for Doctor', 'doc-1', 'Dr. Hany Khalil (demo)', '', ''],
      ['26006', 'task-7', 'Initial assessment visit', 'Wound care', 'demo-nurse', 'Sara Nasser (demo)', 1, 'In Progress', 'doc-2', 'Dr. Mariam Fouad (demo)', 'center-2', 'Sunrise Rehabilitation Clinic (demo)'],
      ['26008', 'task-8', 'Dressing supplies reorder', 'Wound care', 'demo-coord', 'Omar Adel (demo)', -1, 'Completed', '', '', '', '']
    ];
    tasks.forEach(function (t, i) {
      put('patients/' + t[0] + '/tasks/' + t[1], {
        title: t[2], serviceType: t[3], assignedToUid: t[4], assignedToName: t[5],
        dueAt: ts(t[6]), status: t[7], doctorId: t[8], doctorName: t[9], centerId: t[10], centerName: t[11],
        contactNotes: 'Demo follow-up notes.', createdAt: ts(-14 + i), updatedAt: ts(-1), createdBy: admin, updatedBy: admin
      });
    });

    // Services, costs, timeline, interactions, file links (fake)
    var services = [
      ['26001', 'svc-1', 'Wound care', -7, 'doc-2', 'Dr. Mariam Fouad (demo)', 'center-2', 'Sunrise Rehabilitation Clinic (demo)', 'done', 'Dressing changed; wound clean.'],
      ['26001', 'svc-2', 'Imaging', -20, 'doc-1', 'Dr. Hany Khalil (demo)', 'center-1', 'Riverbend Medical Center (demo)', 'done', 'X-ray reviewed, no infection signs.'],
      ['26003', 'svc-3', 'Specialist consultation', -10, 'doc-3', 'Dr. Karim Nabil (demo)', 'center-2', 'Sunrise Rehabilitation Clinic (demo)', 'done', 'Rehab plan agreed.'],
      ['26008', 'svc-4', 'Wound care', -2, 'doc-2', 'Dr. Mariam Fouad (demo)', 'center-2', 'Sunrise Rehabilitation Clinic (demo)', 'inprogress', 'Ongoing dressing changes.'],
      ['26006', 'svc-5', 'Laboratory test', -4, '', '', 'center-1', 'Riverbend Medical Center (demo)', 'done', 'Blood work within range.']
    ];
    services.forEach(function (s) {
      put('patients/' + s[0] + '/services/' + s[1], {
        name: s[2], date: isoDay(s[3]), doctorId: s[4], doctorName: s[5], centerId: s[6], centerName: s[7],
        outcome: s[8], notes: s[9], reportUploadedToProtonDrive: s[8] === 'done',
        createdAt: ts(s[3]), updatedAt: ts(s[3] + 1), createdBy: admin, updatedBy: admin
      });
    });
    var costs = [
      ['26001', 'cost-1', 'Wound-care session', 'Dressing and consultation (demo)', 850, 'EGP', -7],
      ['26001', 'cost-2', 'Medical transport', 'Ambulance transfer (demo)', 1200, 'EGP', -20],
      ['26003', 'cost-3', 'Rehabilitation sessions x4', 'Physiotherapy block (demo)', 3200, 'EGP', -10],
      ['26005', 'cost-4', 'Travel deposit', 'Treatment travel deposit (demo)', 1500, 'USD', -15],
      ['26008', 'cost-5', 'Dressing supplies', 'Sterile dressings (demo)', 640, 'EGP', -2]
    ];
    costs.forEach(function (c) {
      put('patients/' + c[0] + '/costs/' + c[1], {
        description: c[2], purpose: c[3], amount: c[4], currency: c[5], date: isoDay(c[6]),
        evidenceType: 'Invoice', receiptStatus: 'attached', requestStatus: 'closed',
        createdAt: ts(c[6]), updatedAt: ts(c[6]), createdBy: admin, updatedBy: admin
      });
    });
    var timeline = [
      ['26001', 'tl-1', 'Admitted for assessment', -28, 'Initial assessment completed (demo).'],
      ['26001', 'tl-2', 'Surgery completed', -21, 'Revision surgery successful (demo).'],
      ['26003', 'tl-3', 'Rehabilitation started', -14, 'First physio session (demo).'],
      ['26005', 'tl-4', 'Travel approved', -9, 'Treatment travel approved (demo).'],
      ['26006', 'tl-5', 'Case opened', -3, 'New patient registered (demo).']
    ];
    timeline.forEach(function (t) {
      put('patients/' + t[0] + '/timeline/' + t[1], {
        title: t[2], eventDate: isoDay(t[3]), notes: t[4],
        createdAt: ts(t[3]), updatedAt: ts(t[3]), createdBy: admin, createdByName: 'Demo Admin', updatedBy: admin
      });
    });
    [
      ['26001', 'int-1', 'Phone', 'Patient confirmed next visit (demo).', 2],
      ['26002', 'int-2', 'Messaging', 'Sent imaging instructions (demo).', 4]
    ].forEach(function (x) {
      put('patients/' + x[0] + '/interactions/' + x[1], {
        channel: x[2], outcome: 'Confirmed', notes: x[3], followUpDate: isoDay(x[4]),
        createdAt: ts(-1), updatedAt: ts(-1), createdBy: admin, createdByName: 'Demo Admin'
      });
    });
    put('patients/26001/protonLinks/link-1', { label: 'Patient files (demo)', url: 'https://example.com/carebridge-demo/patient-26001', createdAt: ts(-20), createdBy: admin });
    put('patients/26005/protonLinks/link-1', { label: 'Travel documents (demo)', url: 'https://example.com/carebridge-demo/patient-26005', createdAt: ts(-9), createdBy: admin });

    // Activity log seed (fake)
    [
      ['log-1', '26001', 'patient', 'CREATE', -28], ['log-2', '26001', 'task', 'CREATE', -14],
      ['log-3', '26003', 'service', 'CREATE', -10], ['log-4', '26006', 'patient', 'CREATE', -3]
    ].forEach(function (l) {
      put('recordLogs/' + l[0], {
        patientId: l[1], recordType: l[2], recordId: l[1], recordPath: 'patients/' + l[1], action: l[3],
        changedFields: ['status'], actorUid: admin, actorName: 'Demo Admin', actorEmail: DEMO_EMAIL, createdAt: ts(l[4])
      });
    });
    return { docs: docs };
  }

  // ---- storage ----
  var memoryFallback = null;
  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(DB_KEY);
      if (raw) { var parsed = JSON.parse(raw); if (parsed && parsed.docs) return parsed; }
    } catch (e) { /* fall through to seed */ }
    if (memoryFallback) return memoryFallback;
    var seeded = seed(); save(seeded); return seeded;
  }
  function save(db) {
    memoryFallback = db;
    try { if (global.localStorage) global.localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* quota: keep memory copy */ }
  }
  function resetDemo() {
    try { if (global.localStorage) global.localStorage.removeItem(DB_KEY); } catch (e) {}
    memoryFallback = null; save(seed());
  }

  // ---- value transform (timestamps / sentinels) ----
  function Timestamp(millis) { this._ms = millis; }
  Timestamp.prototype.toDate = function () { return new Date(this._ms); };
  Timestamp.prototype.toMillis = function () { return this._ms; };
  Object.defineProperty(Timestamp.prototype, 'seconds', { get: function () { return Math.floor(this._ms / 1000); } });
  Timestamp.fromDate = function (d) { return new Timestamp(d.getTime()); };
  Timestamp.fromMillis = function (m) { return new Timestamp(m); };
  Timestamp.now = function () { return new Timestamp(Date.now()); };

  function encode(v) {
    if (v instanceof Timestamp) return { __cbTs: v._ms };
    if (v && v.__cbServerTs) return { __cbTs: Date.now() };
    if (Array.isArray(v)) return v.map(encode);
    if (v && typeof v === 'object') {
      var out = {}; Object.keys(v).forEach(function (k) { if (v[k] !== undefined) out[k] = encode(v[k]); }); return out;
    }
    return v;
  }
  function decode(v) {
    if (Array.isArray(v)) return v.map(decode);
    if (v && typeof v === 'object') {
      if (typeof v.__cbTs === 'number' && Object.keys(v).length === 1) return new Timestamp(v.__cbTs);
      var out = {}; Object.keys(v).forEach(function (k) { out[k] = decode(v[k]); }); return out;
    }
    return v;
  }
  function sortVal(v) {
    if (v && typeof v.__cbTs === 'number') return v.__cbTs;
    if (v instanceof Timestamp) return v._ms;
    return v == null ? '' : v;
  }

  // ---- firestore-style API ----
  var counter = 0;
  function autoId() { return 'demo-' + Date.now().toString(36) + '-' + (++counter).toString(36) + Math.random().toString(36).slice(2, 8); }

  function DocRef(path) { this.path = path; this.id = path.split('/').pop(); }
  DocRef.prototype.collection = function (name) { return new Query(this.path + '/' + name); };
  DocRef.prototype.get = function () {
    var db = load(), data = db.docs[this.path];
    return Promise.resolve(new DocSnap(this, data));
  };
  DocRef.prototype.set = function (data, opts) {
    var db = load(), enc = encode(data || {});
    db.docs[this.path] = (opts && opts.merge && db.docs[this.path]) ? Object.assign({}, db.docs[this.path], enc) : enc;
    save(db); return Promise.resolve();
  };
  DocRef.prototype.update = function (data) {
    var db = load();
    if (!db.docs[this.path]) { var e = new Error('No document to update: ' + this.path); e.code = 'firestore/not-found'; return Promise.reject(e); }
    db.docs[this.path] = Object.assign({}, db.docs[this.path], encode(data || {}));
    save(db); return Promise.resolve();
  };
  DocRef.prototype.delete = function () {
    var db = load(); delete db.docs[this.path]; save(db); return Promise.resolve();
  };

  function DocSnap(ref, raw) { this.ref = ref; this.id = ref.id; this.exists = raw !== undefined; this._raw = raw; }
  DocSnap.prototype.data = function () { return this.exists ? decode(JSON.parse(JSON.stringify(this._raw))) : undefined; };

  function Query(path) { this.path = path; this._where = []; this._order = null; this._limit = null; this._after = null; }
  Query.prototype.doc = function (id) { return new DocRef(this.path + '/' + (id == null || id === '' ? autoId() : String(id))); };
  Query.prototype.where = function (field, op, value) { var q = this._clone(); q._where.push([field, op, value]); return q; };
  Query.prototype.orderBy = function (field, dir) { var q = this._clone(); q._order = [field, dir || 'asc']; return q; };
  Query.prototype.limit = function (n) { var q = this._clone(); q._limit = n; return q; };
  Query.prototype.startAfter = function (snap) { var q = this._clone(); q._after = snap && snap.id ? snap.id : snap; return q; };
  Query.prototype._clone = function () {
    var q = new Query(this.path); q._where = this._where.slice(); q._order = this._order; q._limit = this._limit; q._after = this._after; return q;
  };
  Query.prototype.add = function (data) { var ref = this.doc(); return ref.set(data).then(function () { return ref; }); };
  Query.prototype.get = function () {
    var db = load(), prefix = this.path + '/', rows = [];
    Object.keys(db.docs).forEach(function (p) {
      if (p.indexOf(prefix) !== 0) return;
      var rest = p.slice(prefix.length);
      if (rest.indexOf('/') !== -1) return; // direct children only
      rows.push({ id: rest, raw: db.docs[p] });
    });
    var self = this;
    this._where.forEach(function (w) {
      rows = rows.filter(function (r) {
        var v = sortVal(r.raw[w[0]]), target = sortVal(encode(w[2]));
        if (w[1] === '==') return v === target;
        if (w[1] === '!=') return v !== target;
        if (w[1] === '>') return v > target;
        if (w[1] === '>=') return v >= target;
        if (w[1] === '<') return v < target;
        if (w[1] === '<=') return v <= target;
        return true;
      });
    });
    rows.sort(function (a, b) {
      if (self._order) {
        var field = self._order[0], dir = self._order[1] === 'desc' ? -1 : 1;
        var av = field && field.__cbDocId ? a.id : sortVal(a.raw[field]);
        var bv = field && field.__cbDocId ? b.id : sortVal(b.raw[field]);
        if (av < bv) return -1 * dir; if (av > bv) return 1 * dir;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    if (this._after != null) {
      var idx = rows.findIndex(function (r) { return r.id === self._after; });
      if (idx >= 0) rows = rows.slice(idx + 1);
    }
    if (this._limit != null) rows = rows.slice(0, this._limit);
    var docs = rows.map(function (r) { return new DocSnap(new DocRef(self.path + '/' + r.id), r.raw); });
    return Promise.resolve({ docs: docs, size: docs.length, empty: docs.length === 0, forEach: function (fn) { docs.forEach(fn); } });
  };

  function Batch() { this._ops = []; }
  Batch.prototype.set = function (ref, data, opts) { this._ops.push(['set', ref, data, opts]); return this; };
  Batch.prototype.update = function (ref, data) { this._ops.push(['update', ref, data]); return this; };
  Batch.prototype.delete = function (ref) { this._ops.push(['delete', ref]); return this; };
  Batch.prototype.commit = function () {
    var db = load();
    this._ops.forEach(function (op) {
      if (op[0] === 'set') {
        var enc = encode(op[2] || {});
        db.docs[op[1].path] = (op[3] && op[3].merge && db.docs[op[1].path]) ? Object.assign({}, db.docs[op[1].path], enc) : enc;
      } else if (op[0] === 'update') {
        if (db.docs[op[1].path]) db.docs[op[1].path] = Object.assign({}, db.docs[op[1].path], encode(op[2] || {}));
      } else if (op[0] === 'delete') { delete db.docs[op[1].path]; }
    });
    save(db); return Promise.resolve();
  };

  var firestoreStub = {
    collection: function (name) { return new Query(String(name)); },
    batch: function () { return new Batch(); },
    runTransaction: function (fn) {
      var tx = {
        get: function (ref) { return ref.get(); },
        set: function (ref, data, opts) { ref.set(data, opts); return tx; },
        update: function (ref, data) { ref.update(data); return tx; },
        delete: function (ref) { ref.delete(); return tx; }
      };
      return Promise.resolve().then(function () { return fn(tx); });
    },
    enablePersistence: function () { return Promise.resolve(); },
    useEmulator: function () {},
    settings: function () {}
  };

  // ---- auth stub ----
  function makeUser(email, uid, displayName) {
    return {
      uid: uid, email: email, displayName: displayName || email, emailVerified: true,
      getIdToken: function () { return Promise.resolve('demo-token'); },
      getIdTokenResult: function () { return Promise.resolve({ claims: {} }); },
      reload: function () { return Promise.resolve(); },
      updatePassword: function () { return Promise.resolve(); },
      updateProfile: function (p) { if (p && p.displayName) this.displayName = p.displayName; return Promise.resolve(); },
      sendEmailVerification: function () { return Promise.resolve(); }
    };
  }
  var listeners = [];
  var authStub = {
    currentUser: null,
    setPersistence: function () { return Promise.resolve(); },
    useEmulator: function () {},
    onAuthStateChanged: function (cb) {
      listeners.push(cb);
      var user = authStub.currentUser;
      setTimeout(function () { cb(user); }, 0);
      return function () { listeners = listeners.filter(function (l) { return l !== cb; }); };
    },
    signInWithEmailAndPassword: function (email, password) {
      if (String(email || '').trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) {
        authStub.currentUser = makeUser(DEMO_EMAIL, DEMO_UID, 'Demo Admin');
        try { global.localStorage && global.localStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
        listeners.forEach(function (cb) { cb(authStub.currentUser); });
        return Promise.resolve({ user: authStub.currentUser });
      }
      var err = new Error('Invalid demo email or password. Use the demo login shown on this page.');
      err.code = 'auth/invalid-credential';
      return Promise.reject(err);
    },
    createUserWithEmailAndPassword: function (email) {
      // Demo only: creates a local roster entry, never a real account, session unchanged.
      return Promise.resolve({ user: makeUser(String(email || '').toLowerCase(), 'demo-user-' + autoId(), '') });
    },
    sendPasswordResetEmail: function () { return Promise.resolve(); },
    signOut: function () {
      authStub.currentUser = null;
      try { global.localStorage && global.localStorage.removeItem(SESSION_KEY); } catch (e) {}
      listeners.forEach(function (cb) { cb(null); });
      return Promise.resolve();
    }
  };
  try {
    if (global.localStorage && global.localStorage.getItem(SESSION_KEY) === '1') {
      authStub.currentUser = makeUser(DEMO_EMAIL, DEMO_UID, 'Demo Admin');
    }
  } catch (e) {}

  global.firebase = {
    initializeApp: function () {
      return { auth: function () { return authStub; }, firestore: function () { return firestoreStub; }, delete: function () { return Promise.resolve(); } };
    },
    auth: function () { return authStub; },
    firestore: Object.assign(function () { return firestoreStub; }, {
      Timestamp: Timestamp,
      FieldValue: { serverTimestamp: function () { return { __cbServerTs: true }; } },
      FieldPath: { documentId: function () { return { __cbDocId: true }; } }
    })
  };
  global.firebase.auth.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };

  global.carebridgeDemo = {
    email: DEMO_EMAIL, password: DEMO_PASSWORD, reset: resetDemo,
    signIn: function () { return authStub.signInWithEmailAndPassword(DEMO_EMAIL, DEMO_PASSWORD); }
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { firebase: global.firebase, carebridgeDemo: global.carebridgeDemo, seed: seed, DB_KEY: DB_KEY };
  }
})(typeof window !== 'undefined' ? window : globalThis);
