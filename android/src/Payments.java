package in.personalplanner.review;

import android.app.Notification;
import android.content.*;
import android.os.Bundle;
import android.service.notification.*;
import java.util.*;
import org.json.*;

public class Payments extends NotificationListenerService {
    static SharedPreferences store(Context context) {
        return context.getSharedPreferences("inbox", MODE_PRIVATE);
    }

    @Override public void onNotificationPosted(StatusBarNotification event) {
        if (event == null) return;
        String provider = Payment.provider(event.getPackageName());
        if (provider == null || !store(this).getBoolean("enabled", false)) return;
        Notification n = event.getNotification();
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || n.extras == null) return;
        Bundle fields = n.extras;
        CharSequence body = fields.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (body == null) body = fields.getCharSequence(Notification.EXTRA_TEXT, "");
        String title = fields.getCharSequence(Notification.EXTRA_TITLE, "").toString();
        Payment payment = Payment.parse(title + (title.contentEquals(body) ? "" : " " + body));
        if (payment == null) return;
        long time = event.getPostTime();
        String id = UUID.nameUUIDFromBytes((provider + ":" + event.getId() + ":" + time +
            ":" + payment.paise + ":" + payment.incoming).getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
        try {
            JSONArray list = pending(this);
            JSONArray next = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject item = list.getJSONObject(i);
                if (id.equals(item.getString("id"))) return;
                if (time - item.getLong("time") < 30L * 86400000 && i >= list.length() - 499)
                    next.put(item);
            }
            next.put(new JSONObject().put("id", id).put("source", provider)
                .put("time", time).put("paise", payment.paise).put("income", payment.incoming)
                .put("name", payment.name));
            store(this).edit().putString("drafts", next.toString()).apply();
        } catch (JSONException ignored) { /* No raw notification logging. */ }
    }

    static JSONArray pending(Context context) {
        try { return new JSONArray(store(context).getString("drafts", "[]")); }
        catch (JSONException invalid) { return new JSONArray(); }
    }
}
