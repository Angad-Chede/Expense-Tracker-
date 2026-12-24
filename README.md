# Expense Planner

Run npm ci and npm run dev for the local React app. Use npm test, npm run lint and npm run build for checks. Production uses Vercel Functions and a private Blob store.

## Personal sync

Open Settings → Private sync & backup on the device with your real data. Download a JSON copy and pair that device first. Wait for Sync now to show Synced before pairing the next device. Local ledgers stay separate. Disconnect restores the previous browser ledger. Export is a readable archive with no automatic import. Existing browser-only credentials are unused and excluded from sync.

Each paired browser keeps a key and local data in localStorage. Anyone with the key or access to that browser can access the ledger. Requests authenticate via a bearer key over HTTPS. Server storage is private, without application-level end-to-end encryption. Use trusted devices only. To revoke a lost key, rotate the production hash, redeploy and pair trusted devices again.

## Self-hosting

Connect a private Vercel Blob store with BLOB_READ_WRITE_TOKEN. Generate 32 random bytes encoded as base64url for the pairing key, and set PLANNER_KEY_HASH to the lowercase SHA-256 hex digest of that exact text without a newline. Keep both variables server-side. Each deployment with its own ledger needs a separate store. Local vite dev does not serve the API.

One household ledger per store. The API conditionally writes a snapshot up to 2 MB. Concurrent edits require choosing a copy. Active devices poll once a minute and sync after changes. Storage and function quotas apply. Back up before clearing site data. Browser speech recognition may use a network service. Typed commands are local. Exchange rates come from Frankfurter or manual input.

## QR pairing

On an already paired browser, choose Pair phone with QR code under Private sync. Scan with the phone camera, open the link in your normal browser and confirm pairing. The single-use invitation expires after two minutes. Closing the QR hides it but does not cancel it. The device credential lasts until disconnected locally or invalidated by server key rotation. Keep the code private. Polling pauses after four minutes without interaction and resumes on activity.
