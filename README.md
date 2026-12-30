# Expense Planner

See the [release plan and manual trial checklist](RELEASE-PLAN.md) for the signed Android app and the separate web workflow.

Run npm ci and npm run dev for the local React app. Use npm test, npm run lint and npm run build for checks. Production uses Vercel Functions and a private Blob store.

## Spending

The dashboard opens on the current month. Daily shows the selected day's spending with seven days of context. Monthly shows each day of the calendar month. Yearly shows all twelve months. Select a point on the line to open that period, or use the arrows and date picker. The chart menu switches between individual and cumulative amounts. A new ledger shows a labeled chart preview until a payment is recorded. The ring groups expenses by category or payee. Income and credits are excluded. India time sets the current date.

Use Add payment to record an expense and Set budget to choose a recurring monthly limit. Search transaction history within the selected period by payee, category, amount or date. Select a payment to edit or remove it.

## Personal sync

Open Device sync using the circular arrows on the device with your real data. Download a JSON copy and pair that device first. Wait for Sync now to show Synced before pairing the next device. Local ledgers stay separate. Disconnect restores the previous browser ledger. Device sync offers encrypted web export and restore. A web restore accepts a .pln web backup or the earlier JSON export in an empty unpaired browser. Android .pln files go through statement import for review. Existing browser-only credentials are unused and excluded from sync.

Each paired browser keeps a key and local data in localStorage. Anyone with the key or access to that browser can access the ledger. Requests authenticate via a bearer key over HTTPS. Server storage is private, without application-level end-to-end encryption. Use trusted devices only. To revoke a lost key, rotate the production hash, redeploy and pair trusted devices again.

## Self-hosting

Connect a private Vercel Blob store with BLOB_READ_WRITE_TOKEN. Generate 32 random bytes encoded as base64url for the pairing key, and set PLANNER_KEY_HASH to the lowercase SHA-256 hex digest of that exact text without a newline. Keep both variables server-side. Each deployment with its own ledger needs a separate store. Local vite dev does not serve the API.

One household ledger per store. The API conditionally writes a snapshot up to 2 MB. Concurrent edits require choosing a copy. Active devices poll once a minute and sync after changes. Storage and function quotas apply. Back up before clearing site data.

## QR pairing

On an already paired browser, choose Pair phone with QR code under Private sync. Scan with the phone camera, open the link in your normal browser and confirm pairing. The single-use invitation expires after two minutes. Closing the QR hides it but does not cancel it. The device credential lasts until disconnected locally or invalidated by server key rotation. Keep the code private. Polling pauses after four minutes without interaction and resumes on activity.

## Bank statements

Choose the upload icon at the top of Spending. Use CSV, TSV, XLSX or a text-based table PDF (up to 10 MB, 100 PDF pages, 10,000 transactions). Scans, legacy XLS and irregular or wrapped PDF tables may need a CSV export. A sample layout is available at /statement-template.csv. The example contains synthetic records.

Files and PDF passwords are processed in the browser. Check the sheet, headings, date order, debit and credit mapping, currency, skipped rows and preview totals. Positive signed amounts default to income unless a direction is present or you choose the expense option. No currency conversion takes place. Opening and closing balances are not transactions. Import changes the planner balance by selected credits minus selected expenses. If your balance already includes the selected transactions, choose Keep it unchanged at approval to avoid counting their effect twice. Reconcile against the bank after importing.

Categories are local keyword suggestions. Corrections override suggestions. Reference digests and normalized transaction details are compared within the file and against the current ledger again at save time. Similar payments start unchecked. Without stable references, verify matches carefully, especially when the bank changes dates or descriptions. 