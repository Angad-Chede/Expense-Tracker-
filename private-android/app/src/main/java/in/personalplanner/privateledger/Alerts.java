package in.personalplanner.privateledger;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.time.Instant;

public final class Alerts extends BroadcastReceiver {
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("capture", Context.MODE_PRIVATE);
    }

    static boolean listening(Context c) {
        return c.checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
            && c.getPackageManager().getComponentEnabledSetting(new ComponentName(c, Alerts.class))
               == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    static boolean active(Context c) {
        return listening(c) && !prefs(c).getString("sender", "").isEmpty();
    }

    static void enable(Context c, boolean on) {
        c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, Alerts.class),
            on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction()) || !listening(context)) return;
        SharedPreferences settings = prefs(context);
        String allowed = settings.getString("sender", "");
        try {
            SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
            if (parts == null || parts.length == 0 || parts.length > 8) return;
            String label = parts[0] == null ? "" : Debit.sender(parts[0].getOriginatingAddress());
            if (label.isEmpty()) return;
            for (SmsMessage part : parts) {
                if (part == null || !label.equals(Debit.sender(part.getOriginatingAddress()))) return;
            }
            if (allowed.isEmpty()) {
                enable(context, false);
                settings.edit().putString("candidate",label).apply();
                return;
            }
            if (!allowed.equals(label)) return;
            StringBuilder text = new StringBuilder();
            for (SmsMessage part : parts) {
                if (part.getMessageBody() == null) return;
                text.append(part.getMessageBody());
            }
            long stamp = parts[0].getTimestampMillis();
            if (stamp <= 0 || stamp > System.currentTimeMillis() + 300000L) stamp = System.currentTimeMillis();
            Debit debit = Debit.parse(text.toString(), Instant.ofEpochMilli(stamp));
            if (debit == null) return;
            Book.add(context, debit, stamp);
            settings.edit().putLong("refresh", System.nanoTime()).apply();
        } catch (Exception failure) {
            settings.edit().putBoolean("error", true).apply();
        }
    }
}
