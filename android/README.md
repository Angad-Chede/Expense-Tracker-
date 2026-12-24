# Planner Inbox for Android

This personal companion is for Android 8.1 and later. Its package is in.personalplanner.review. It targets the owner's production planner domain in Inbox.java. Change that domain before building for a different site. Never send someone else's records to this deployment.

## Setup and daily use

1. Pair the phone's default browser from the computer's Private sync page using a fresh QR invitation. Use a normal browser tab with persistent site storage. The ledger must use INR.
2. Transfer the locally built Planner-Inbox.apk to the phone and install it only if you trust the build. Android and device policies can restrict notification access for apps installed outside a store. If access is blocked, leave it off and use manual transactions.
3. In Planner Inbox, choose Enable capture. Review the Android notification access permission and grant it only if comfortable. Android provides broad access. The service filters the sender package before reading the payment text. No SMS, accessibility or internet permission is requested. Pause stops processing. Revoke access in Android settings to stop delivery.
4. Check Planner Inbox daily after your usual payments. Drafts are grouped by notification date in India. Review in planner opens one draft in the browser. Check the name, amount, date, direction and category before approving. A network connection is required to check for duplicates. Verify the paired ledger has synced, then remove the local draft. Self-transfers are not income or spending.
5. Compare with actual bank statements. Missing, redacted, delayed or repeated alerts and unrecognized formats can produce missing, inaccurate or duplicate drafts. Only new recognized English PhonePe and Google Pay alerts are handled. This is not a bank feed. No historical import, balance verification or payment initiation is performed.

## Privacy

The on-device queue stores up to 500 summaries in app-private preferences. Drafts older than 30 days are pruned on subsequent captures. Full notification text is not saved. Opening a draft sends its name, amount, notification time, app, direction and random-looking draft ID to the browser as a URL fragment. The browser and its extensions may see that link. The review page removes the fragment from the address bar, treats it as untrusted and waits for approval. Never approve an unexpected draft. The browser sends approved records through normal planner sync. The same saved draft ID blocks repeat approval. Different alerts with matching direction, date and amount require confirmation.

## Build on Windows

Run ./build.ps1 in PowerShell with JDK 17+, Android platform 36 and Build Tools 36.0.0. The script tests the parser, compiles the app and verifies APK signing. The APK is produced one level above the repository. The signing key and password file are local under LocalAppData/PlannerInboxSigning. Keep them private and backed up for updates. Do not commit installers, passwords or signing keys.
