# CareBridge — white-label demo

Exact same design, layout and features as the current `hosting/index.html`,
with neutral branding: **CareBridge — Patient & Wound Care System**.

- Live demo: https://carebridge-demo.web.app/
- Demo login (shown on the login page, one-click button included):
  `demo@carebridge.example` / `demo1234`
- All data is invented (8 patients, 3 doctors, 2 centers, tasks, services,
  costs, timeline, contacts, file links). No real patient data.
- Fully local: `demo-layer.js` implements the small auth/firestore-style API
  the UI uses on top of `localStorage`. It never connects to the real
  Firebase project (no Firestore/Auth network calls; CSP `connect-src 'self'`).
- Add / edit / delete patients, doctors, centers, tasks, services, costs etc.
  all work and persist in the browser.
- **Reset demo data**: button on the login page and in the app footer
  (or run `carebridgeDemo.reset()` in the console), then the page reloads
  with the original invented seed data.

## Deploy (demo site only)

```sh
cd white-label
firebase deploy --only hosting:carebridge-demo --project wfh-wounds
```

This deploys only the `carebridge-demo` hosting site. It does not touch the
`wfh-wounds` site, Firestore, Auth, or rules.

## Tests

```sh
node white-label/tests/demo.test.mjs
```

Covers inline-script syntax, branding/no-real-backend string checks, seed
counts, demo login, patient add/edit/delete, task batch write + queries,
pagination, transactions, localStorage persistence, and reset.

## Rollback

Redeploy the previous simplified demo from `marketing-demo/`:

```sh
cd marketing-demo
firebase deploy --only hosting --project wfh-wounds
```

(or restore the previous release of the `carebridge-demo` site in the
Firebase console → Hosting.)
