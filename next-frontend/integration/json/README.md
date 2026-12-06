# Central frontend JSON

This folder is the single source location for Next.js application fixtures, shared synthetic entities, schemas, illustrative contract examples, page mapping, and integration status. Files prefixed with `fixture-` are synthetic Development-only data. Schemas and examples are unapproved proposals, not Backend or Mobile contracts.

The root `integration/` directory retains human-readable documentation only. Runtime configuration, package manifests, generated/session files, and server-side staging fixtures are intentionally outside this folder; the staging fixture is consumed by isolated server-side code and is not changed by this frontend-only task.

<!-- EDIT BY NADA -->
The fleet fixtures share unit, company, account, and technician IDs across Dashboard, All Units, Observer Reports, Support, Installations, and Maintenance Reports. The 24-unit Admin fleet includes online, offline, low-battery, 0V, and no-data samples; its counters describe those fleet units. Account 001 has 24 units, Account 002 has 5, Account 003 has 5, and Account 004 has 8, for 42 units across all four accounts. The Admin dashboard filters units using `fleet.unitIds`, while customer dashboards use the authenticated customer's account scope.

Observer report samples live in `fixture-observer-reports.json`. SMS/WhatsApp sample data is split across four files, with no sample records embedded in React or TypeScript:

| File | Data |
| --- | --- |
| `fixture-sms-units.json` | 12 synthetic recipient units, device types, connection status, and reserved test SIM numbers |
| `fixture-sms-contacts.json` | 8 sample contacts and groups with account ownership |
| `fixture-sms-messages.json` | 28 dated sample messages across SMS/WhatsApp, sources and statuses |
| `fixture-sms-quota.json` | Sample allowance, renewal day, and the fixture revision |

The SMS provider loads these files through the central fixture loader and filters contacts, units and history by the verified account scope. Message recipients use reserved fictional 555-01xx numbers. Browser edits remain local to each Development user and never contact a messaging provider. Updating `fixtureRevision` in the quota JSON reloads the JSON seed instead of an older browser snapshot. The Quota tab derives its counters, cycle and latest local attempt from the loaded records. PDF/Excel export uses the shared Observer letterhead renderer; no message is delivered by an export.

<!-- EDIT BY NADA -->
The Engineer Review fixture links visits, tickets, technicians, and units by shared IDs. It contains two visits and 12 unit records: the first visit has 10 units (eight Approved and two Pending Review), and the second has 2 units (one Completed by Technician and one Waiting for Technician). This sample exercises per-unit decisions and the final ticket-resolution boundary.

Support-ticket submissions created in Development JSON mode are written only to `fixture-support-ticket-submissions.json`. The local Next.js API validates selected synthetic units, then adds saved submissions to the customer Support Tickets board and the Technical Support queue. This is temporary local JSON persistence; it does not contact customers or an external support system.
