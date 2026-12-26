# Private Planner for Android

This is a standalone Android 11+ project for an offline Bank of Baroda UPI spending report. The signed APK is for direct installation. Real SMS delivery and physical-device behavior still need testing. This app never syncs automatically. Use an encrypted file to transfer selected payments to the web planner.

## How capture works after approval and installation

1. Use a secure screen lock and tap **Unlock**. Read the SMS disclosure. Capture starts off.
2. Enter the sender label shown above a genuine bank alert. If unsure, choose **Find sender from next SMS** and allow incoming SMS. Return after the next bank text. The finder suggests the first matching label and then stops. It does not count that first text. Compare the suggestion with the bank SMS before confirming. Never enter the message body, a PIN or an account number.
3. Choose **Allow new payment alerts**. **Capture on** means the receiver is enabled. It does not prove that the bank sends supported alerts. Check the first few payments against your statement.
4. Choose **Daily**, **Monthly** or **Yearly**. The daily total covers the selected date, with seven days of context. Monthly bars represent days. Yearly bars represent months. Use the arrows or tap the date to jump. Switch between category and payee totals. No reminders, emails or notifications are sent.
5. **Capture & privacy** lets you stop capture, change the sender after stopping, or erase all local records and keys. Revoke SMS permission in Android settings to remove access. Erasure does not delete the original messages from your SMS app.

## Reviewing payments

From View report, choose Daily and select the date before adding a payment. No SMS permission is needed for manual entry. Tap a payment to edit the amount, payee or category. Leave category blank to suggest it again. Exclude removes the payment from totals and charts while keeping it available on that day for restoration. Editing a captured entry preserves its duplicate identifier. A manual entry and a later SMS are separate records.

## Coverage and privacy

Android grants access to incoming SMS across senders. The app checks sender labels first. Discovery looks for six-letter headers containing BOB or equal to BARODA with optional carrier prefix and service suffix. Labels are hints and can be spoofed. Once configured, only the selected normalized sender's new messages are parsed. There is no inbox history access or recovery of missed alerts. If texts are absent, delayed, in another language or in an unfamiliar format, totals may be incomplete.

The parser looks for English UPI debit wording and a single amount before the balance. It rejects common OTP, failed, pending and reversal messages. It counts gross outflow, including transfers and other UPI apps. Refunds are not subtracted. The day comes from the SMS timestamp in India. Name and category are estimates. A bank text may omit who was paid, location and what was purchased.

A keyed index deduplicates recognized 12-digit payment references. Without one, identical timestamps, amounts and payees are treated as a repeat. Different delivery times can produce duplicates and identical same-time payments could merge.

The app requests RECEIVE_SMS and USE_BIOMETRIC. It has no internet, notification listener, accessibility, read-history or SMS sending permissions. Payment summaries use AES-GCM and keyed indexes in app-private SQLite with Android Keystore keys. The original SMS and full reference are not saved in the ledger. The sender label and control flags are local preferences. The receiver can write in the background, so device authentication gates the UI separately from the storage keys. Anyone with the device credential or an enrolled biometric may open the report. Device compromise, the SMS app, carrier, system services and their backups are outside this app's controls. Android system backups and automatic device transfer are disabled. You can create a password-protected file manually. Losing the device, uninstalling or erasing storage can permanently lose the report.

## Verification and release

Use JDK 17, Gradle 9.5.0 and Android SDK 36. From this folder in PowerShell run

```powershell
$out = Join-Path $env:TEMP "private-planner-checks"
$src = "app/src/main/java/in/personalplanner/privateledger"
javac -encoding UTF-8 -d $out "$src/Debit.java" "$src/Periods.java" "$src/Entry.java" tests/DebitTest.java
if ($LASTEXITCODE -eq 0) { java -cp $out in.personalplanner.privateledger.DebitTest }
gradle :app:assembleRelease :app:assembleTrial :app:lintTrial :app:bundleRelease :app:lintRelease
./sign-release.ps1
```

The isolated trial uses the local Android debug signing key with debugging disabled. Transfer only via explicit encrypted backup to an empty ledger. Preserve the release signing material in LocalAppData/PrivatePlannerSigning privately for future updates. The synthetic tests do not exercise Android permission delivery, background processing, SQLite, Keystore or the phone UI. See [release plan](../RELEASE-PLAN.md) for the manual checklist.

Keep Play Protect on. Distribution through Google Play requires a developer account, signing, privacy disclosures, an accurate Data safety form and a restricted SMS permission declaration under [SMS-based money management](https://support.google.com/googleplay/android-developer/answer/10208820?hl=en). Approval is discretionary. The unsigned .aab is a build artifact and cannot be installed directly. No release has been submitted.
