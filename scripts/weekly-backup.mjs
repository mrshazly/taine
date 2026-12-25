#!/usr/bin/env node
/**
 * Weekly full backup for WFH WOUNDS (Firebase project wfh-wounds).
 *
 * Exports, into a dated folder inside the PRIVATE backup repo working copy
 * (default ~/workspace/projects/wfh-wounds-backup, repo mrshazly/wfh-wounds-backup):
 *   - Firestore: every root collection, recursively incl. subcollections
 *       firestore/<collection>.full.json      raw REST documents (+ _subcollections)
 *       firestore-decoded/<collection>.json   decoded plain values (+ _id, _subcollections)
 *   - Auth users (includes password hashes): auth/users.json  (firebase auth:export)
 *   - Config: firebase.json, firestore.rules, storage.rules, .firebaserc,
 *             hosting/index.html, hosting/service-worker.js, hosting/manifest.webmanifest
 *   - manifest.json (counts), README.md, SHA256SUMS
 *
 * WARNING: the output contains patient data and Auth password hashes.
 * It must ONLY ever be pushed to the private repo mrshazly/wfh-wounds-backup,
 * never to the public mrshazly/wounded-care-tracker repo. Verify the backup
 * repo is still private before every push.
 *
 * Auth: reuses the already-authorized Firebase CLI login
 * (~/workspace/tools/firebase-cli, XDG_CONFIG_HOME pointed at its .config).
 * No token is printed or written to disk by this script.
 *
 * Usage:
 *   node scripts/weekly-backup.mjs [--label 2026-12-25-weekly] [--out-root <dir>]
 *                                  [--repo-root <dir>] [--skip-auth] [--dry-run]
 * --dry-run prints collection/document counts only and writes nothing.
 *
 * After a real run, push the new folder to the private repo (agent step,
 * via the GitHub connector push-files route after verifying private=true).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const dryRun = args.includes('--dry-run');
const skipAuth = args.includes('--skip-auth');
const project = opt('--project', 'wfh-wounds');
const repoRoot = path.resolve(opt('--repo-root', path.dirname(path.dirname(fileURLToPath(import.meta.url)))));
const outRoot = path.resolve(opt('--out-root', path.join(os.homedir(), 'workspace/projects/wfh-wounds-backup')));
const today = new Date().toISOString().slice(0, 10);
const label = opt('--label', `${today}-weekly`);
if (!/^[A-Za-z0-9._-]+$/.test(label)) throw new Error(`Unsafe label: ${label}`);
if (outRoot.startsWith(repoRoot)) throw new Error('Refusing: backup output must not be inside the public app repo.');

const firebaseCliDir = opt('--firebase-cli-dir', path.join(os.homedir(), 'workspace/tools/firebase-cli'));
process.env.XDG_CONFIG_HOME = process.env.XDG_CONFIG_HOME || path.join(firebaseCliDir, '.config');
process.env.CI = 'true';

const require = createRequire(import.meta.url);
const fbAuth = require(path.join(firebaseCliDir, 'node_modules/firebase-tools/lib/auth.js'));
const account = fbAuth.getGlobalDefaultAccount();
if (!account?.tokens?.refresh_token) throw new Error('No authorized Firebase CLI login found.');
const token = await fbAuth.getAccessToken(account.tokens.refresh_token, []);
const accessToken = typeof token === 'string' ? token : token.access_token;
if (!accessToken) throw new Error('Could not obtain a Firebase access token.');

const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
async function api(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${url.split('?')[0]} -> ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function listCollectionIds(docPath) {
  const url = docPath ? `${base}/${docPath}:listCollectionIds` : `${base}:listCollectionIds`;
  const out = [];
  let pageToken;
  do {
    const body = { pageSize: 100, ...(pageToken ? { pageToken } : {}) };
    const data = await api(url, { method: 'POST', body: JSON.stringify(body) });
    out.push(...(data.collectionIds || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

async function listDocuments(collectionPath) {
  const docs = [];
  let pageToken;
  do {
    const qs = new URLSearchParams({ pageSize: '300', ...(pageToken ? { pageToken } : {}) });
    const data = await api(`${base}/${collectionPath}?${qs}`);
    docs.push(...(data.documents || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  for (let i = 0; i < docs.length; i += 8) {
    await Promise.all(docs.slice(i, i + 8).map(async (doc) => {
      const docPath = doc.name.split('/documents/')[1];
      const subs = await listCollectionIds(docPath);
      if (subs.length) {
        doc._subcollections = {};
        for (const sub of subs) doc._subcollections[sub] = await listDocuments(`${docPath}/${sub}`);
      }
    }));
  }
  return docs;
}

function decodeValue(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  return v;
}
function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));
}
function decodeDoc(doc) {
  const out = { _id: doc.name.split('/').pop(), ...decodeFields(doc.fields || {}) };
  if (doc._subcollections) {
    out._subcollections = Object.fromEntries(
      Object.entries(doc._subcollections).map(([k, docs]) => [k, docs.map(decodeDoc)]),
    );
  }
  return out;
}
function countDocs(docs) {
  return docs.reduce((n, d) => n + 1 + Object.values(d._subcollections || {}).reduce((m, s) => m + countDocs(s), 0), 0);
}

const collections = await listCollectionIds('');
const exported = {};
const counts = {};
for (const col of collections) {
  exported[col] = await listDocuments(col);
  counts[col] = { rootDocuments: exported[col].length, totalDocuments: countDocs(exported[col]) };
  console.log(`${col}: ${counts[col].rootDocuments} root, ${counts[col].totalDocuments} total`);
}
if (dryRun) {
  console.log('Dry run only — nothing written.');
  process.exit(0);
}

const outDir = path.join(outRoot, label);
if (fs.existsSync(outDir)) throw new Error(`Refusing to overwrite existing backup folder: ${outDir}`);
for (const sub of ['firestore', 'firestore-decoded', 'config', 'auth']) {
  fs.mkdirSync(path.join(outDir, sub), { recursive: true, mode: 0o700 });
}
const written = [];
function writeJson(rel, data) {
  const file = path.join(outDir, rel);
  fs.writeFileSync(file, `${JSON.stringify(data, null, 1)}\n`, { mode: 0o600 });
  written.push(rel);
}
for (const col of collections) {
  writeJson(`firestore/${col}.full.json`, exported[col]);
  writeJson(`firestore-decoded/${col}.json`, exported[col].map(decodeDoc));
}

if (!skipAuth) {
  const firebaseBin = path.join(firebaseCliDir, 'node_modules/.bin/firebase');
  execFileSync(firebaseBin, ['auth:export', path.join(outDir, 'auth/users.json'), '--project', project], {
    stdio: 'inherit',
    env: { ...process.env },
  });
  fs.chmodSync(path.join(outDir, 'auth/users.json'), 0o600);
  written.push('auth/users.json');
}

const configFiles = [
  'firebase.json', 'firestore.rules', 'storage.rules', '.firebaserc',
  'hosting/index.html', 'hosting/service-worker.js', 'hosting/manifest.webmanifest',
];
for (const rel of configFiles) {
  const src = path.join(repoRoot, rel);
  if (!fs.existsSync(src)) continue;
  const destRel = `config/${path.basename(rel)}`;
  fs.copyFileSync(src, path.join(outDir, destRel));
  fs.chmodSync(path.join(outDir, destRel), 0o600);
  written.push(destRel);
}

let gitHead = 'unknown';
try {
  gitHead = execFileSync('git', ['-C', repoRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
} catch { /* config snapshot still valid without git */ }

const manifest = {
  label,
  project,
  createdAt: new Date().toISOString(),
  appRepoHead: gitHead,
  collections: counts,
  authExported: !skipAuth,
  note: 'Contains patient data and Auth password hashes. Private repo only.',
};
writeJson('manifest.json', manifest);
fs.writeFileSync(path.join(outDir, 'README.md'),
  `# WFH WOUNDS backup ${label}\n\nFull Firestore + Auth + config export of Firebase project ${project}.\n` +
  `App repo HEAD at backup time: ${gitHead}\nCounts: ${JSON.stringify(counts)}\n\n` +
  'Contains patient data and Auth password hashes — keep this repo private.\n',
  { mode: 0o600 });
written.push('README.md');

const sums = written.sort().map((rel) => {
  const hash = createHash('sha256').update(fs.readFileSync(path.join(outDir, rel))).digest('hex');
  return `${hash}  ${rel}`;
});
fs.writeFileSync(path.join(outDir, 'SHA256SUMS'), `${sums.join('\n')}\n`, { mode: 0o600 });

console.log(`Backup written to ${outDir} (${written.length + 1} files).`);
console.log('Next: verify mrshazly/wfh-wounds-backup is private, then push this folder there (never to the public repo).');
