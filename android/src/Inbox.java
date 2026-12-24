package in.personalplanner.review;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

public class Inbox extends Activity implements SharedPreferences.OnSharedPreferenceChangeListener {
    private LinearLayout root;
    private static final int LIME = 0xffd1f96b, DARK = 0xff171819, PANEL = 0xff292b2e, MUTED = 0xffbfc2c8;

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout column(int padding, int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(padding);
        box.setPadding(p,p,p,p);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(20));
        box.setBackground(shape);
        return box;
    }
    private void add(LinearLayout parent, View child) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(10);
        parent.addView(child, lp);
    }
    private void text(LinearLayout parent, String value, int size, int color) {
        TextView label = new TextView(this);
        label.setText(value);
        label.setTextColor(color);
        label.setTextSize(size);
        if (size >= 18) label.setTypeface(Typeface.DEFAULT_BOLD);
        add(parent, label);
    }
    private void button(LinearLayout parent, String label, boolean primary, View.OnClickListener action) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(label);
        b.setTextColor(primary ? DARK : Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(primary ? LIME : 0xff404247));
        b.setOnClickListener(action);
        add(parent, b);
    }

    @Override protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(DARK);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        root = column(18, DARK);
        scroll.addView(root);
        setContentView(scroll);
    }
    @Override protected void onResume() {
        super.onResume();
        Payments.store(this).registerOnSharedPreferenceChangeListener(this);
        render();
    }
    @Override protected void onPause() {
        Payments.store(this).unregisterOnSharedPreferenceChangeListener(this);
        super.onPause();
    }
    @Override public void onSharedPreferenceChanged(SharedPreferences prefs, String key) { render(); }

    private void settings() {
        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }
    private void open(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "Install a browser to review payments.", Toast.LENGTH_LONG).show(); }
    }

    private void render() {
        root.removeAllViews();
        SharedPreferences prefs = Payments.store(this);
        boolean granted = getSystemService(NotificationManager.class)
            .isNotificationListenerAccessGranted(new ComponentName(this, Payments.class));
        boolean enabled = prefs.getBoolean("enabled", false);
        text(root, "Planner Inbox", 30, Color.WHITE);
        text(root, enabled && granted ? "Capture on  ·  PhonePe and Google Pay" : "Capture off", 15, LIME);
        text(root, "Android notification access is broad. This app filters by payment app first and keeps matching drafts on this phone. Only Review opens a draft in your browser. Never enter a PIN or OTP.", 14, MUTED);
        button(root, enabled ? "Pause capture" : "Enable capture", !enabled, v -> {
            prefs.edit().putBoolean("enabled", !enabled).apply();
            if (!enabled && !granted) settings();
        });
        button(root, "Notification access settings", false, v -> settings());
        button(root, "Open Expense Planner", false, v -> open("https://expense-tracker-ecru-zeta-63.vercel.app/"));
        JSONArray items = Payments.pending(this);
        text(root, "Daily review  ·  " + items.length(), 22, Color.WHITE);
        text(root, "Review in your paired browser, then remove the draft here. Removing a draft never deletes a saved transaction. Up to 500 drafts, pruned on new capture after 30 days.", 14, MUTED);
        if (items.length() == 0) text(root, "No drafts yet. Only new, recognized English payment alerts appear here.", 16, Color.WHITE);
        SimpleDateFormat date = new SimpleDateFormat("EEE, d MMM yyyy", Locale.ENGLISH);
        SimpleDateFormat clock = new SimpleDateFormat("h:mm a", Locale.ENGLISH);
        date.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        clock.setTimeZone(date.getTimeZone());
        String lastDay = "";
        for (int i = items.length()-1; i >= 0; i--) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            Date time = new Date(item.optLong("time"));
            String day = date.format(time);
            if (!lastDay.equals(day)) text(root, day + " · IST", 16, LIME);
            lastDay = day;
            LinearLayout card = column(14, PANEL);
            add(root, card);
            text(card, item.optString("source") + "  ·  " + clock.format(time), 14, MUTED);
            text(card, (item.optBoolean("income") ? "Received " : "Paid ") +
                String.format(Locale.ENGLISH, "₹%,.2f", item.optLong("paise") / 100.0), 24, Color.WHITE);
            if (!item.optString("name").isEmpty()) text(card, item.optString("name"), 16, Color.WHITE);
            button(card, "Review in planner", true, v ->
                open("https://expense-tracker-ecru-zeta-63.vercel.app/review#draft=" + Uri.encode(item.toString())));
            button(card, "Remove draft", false, v -> new AlertDialog.Builder(this)
                .setMessage("Remove this draft from the phone?")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Remove", (dialog, which) -> {
                    JSONArray current = Payments.pending(this);
                    for (int j = 0; j < current.length(); j++)
                        if (item.optString("id").equals(current.optJSONObject(j).optString("id"))) {
                            current.remove(j);
                            break;
                        }
                    prefs.edit().putString("drafts", current.toString()).apply();
                }).show());
        }
    }
}
