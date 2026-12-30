# Expense Planner | Release 1.0 verification

Open [the web app](https://expense-tracker-ecru-zeta-63.vercel.app/) and install the signed Private-Planner.apk on Android 11 or newer. Use Private Planner for offline Bank of Baroda SMS capture. Planner Inbox is optional and sends notification drafts to the paired browser for approval. Check for existing entries before approving the same payment through both routes.

## What ships

| Component | Behavior |
|---|---|
| Phone | Manual payments, SMS capture, corrections, exclusion and restoration, same-day same-amount manual/SMS warnings and encrypted backup |
| Web | Daily, monthly and yearly reports, payment editing, recurring monthly budget, statement and Android imports, encrypted backup and restore |
| Transfer | Phone to web through an explicit encrypted file. Only approved rows sync to paired browsers. Corrections to an already imported record must be made separately on the web |
| Recovery | Restore to an empty destination only. Capture settings and device pairing keys stay out of backups. Keep the password separately. Android and web backups use different data formats |
| Distribution | Signed local APK for personal use. No store submission. Device testing and bank reconciliation remain open |

## One manual test session

Keep real records separate from samples. Use a fresh unpaired browser profile for sample imports and a clean phone ledger for the example totals. Never erase records to test recovery. Use a second clean installation or the isolated trial for that check.

### A. No SMS permission needed

- [ ] Start with an empty trial on a phone with a secure screen lock. Unlock and choose **View report → Daily**. Leave capture off.
- [ ] Add **City Cafe** for **₹250.50** and **Metro** for **₹50** today. Leave category blank. Expect ₹300.50 across two payments, Food & dining and Transport. Check Payee, Monthly and Yearly.
- [ ] Change Metro to ₹60. Expect ₹310.50. Exclude City Cafe and expect ₹60. Reopen the excluded row and uncheck exclusion to restore ₹310.50. Try zero and three decimal places. Neither should save.
- [ ] Add ₹10 yesterday. Check yesterday and today separately, then the seven bars. Check month and year boundaries if relevant. Lock, leave the app, reopen and unlock. Check the corrected totals persist.
- [ ] Exclude the sample rows before comparing with bank records. Expect ₹0 on both days.

### B. Optional Bank of Baroda SMS trial

- [ ] In Capture & privacy, deny permission first and check that manual entry still works. Only grant SMS access if comfortable with Android delivering new SMS across senders. If access is unavailable, leave capture off.
- [ ] Confirm the sender label against a genuine SMS. Sender discovery skips its first matching message. The app does not read previous messages.
- [ ] Compare the next few ordinary UPI debits against the statement, including one received with the phone locked. Check amount, date in India, payee and count. No special payment is needed. Credits and refunds should not add expenses.
- [ ] If a missed payment was entered manually and a late SMS also appears, exclude one copy. Equal amounts alone cannot identify a duplicate.
- [ ] Stop capture, revoke permission and verify reports remain readable. Check erasure only with disposable test data.

### C. Separate web and Planner Inbox checks

- [ ] In a fresh unpaired browser profile, import public/statement-template.csv with day/month/year dates. Expect ₹300 expenses and ₹25,000 income for January 2025. Test undo immediately. Import again and verify a second preview flags repeats.
- [ ] With a test ledger on a configured deployment, pair a second browser via QR. Verify sync, offline recovery, concurrent edits and disconnect. Do not use a real household ledger for conflict tests.
- [ ] Planner Inbox targets the configured production domain. Only use it with your own paired INR ledger. Review a genuine PhonePe or Google Pay draft, approve once, verify one entry on both browsers and check repeat approval is blocked.

Record app version, Android version, step, expected result and actual result for each issue. Keep message bodies, account numbers, credentials and QR codes private.


### D. Backup, transfer and budget

- [ ] On the phone include one sample payment, then open **Capture & privacy → Create encrypted backup**. Choose a new file, unlock again if prompted and use a unique password of at least 12 characters. Confirm a saved backup. The file contains excluded records too.
- [ ] On a second empty installation choose **Restore to empty ledger**. A wrong password must fail. With the correct password check the count and total, confirm restore, and verify categories and exclusions. A repeated restore must leave the existing ledger intact.
- [ ] In the unpaired web test profile, open **Import statement**, choose the phone .pln, enter its password, check that excluded rows are skipped and approve. Reopen the same file to verify duplicate blocking. The web import requires INR.
- [ ] On the web dashboard select **Daily**, choose the sample day and use **Add payment**. Add a distinct amount, correct it in **Transaction history** and check monthly totals. Select **Set budget**, then verify the amount left. Remove only the sample you added.
- [ ] In Device sync choose **Encrypted web backup**, set a new password and export. Restore the web .pln into a different empty unpaired browser profile. Verify payment totals and the budget. Pairing an existing cloud ledger opens a separate copy.
- [ ] After a successful test, check ordinary bank alerts against the actual statement. If a payment has a possible duplicate warning, inspect both rows and exclude one only if it really is the same payment.

## Automated verification

The cross-platform check runs 30 web tests including a Java-produced encrypted sample, 118 private Android logic checks, the notification parser and archive checks, ESLint and a production build. The Android project also builds signed APKs locally. Test the phone UI, background capture, file picker and cross-device sync manually. Report steps, Android version and expected versus observed amounts without including bank messages, credentials or QR codes.
