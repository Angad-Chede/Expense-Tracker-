package in.personalplanner.privateledger;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.*;
import java.util.*;
import org.json.JSONArray;
import java.nio.charset.StandardCharsets;
import java.io.*;

public final class Home extends Activity implements SharedPreferences.OnSharedPreferenceChangeListener {
    private static final int LIME = 0xffdbfa25, DARK = 0xff021b12, PANEL = 0xff153c2b, MUTED = 0xffbad4c6;
    private static final int BLUE = 0xff178afa, FIELD = 0xff28513e;
    private LinearLayout root;
    private AlertDialog dialog;
    private CancellationSignal challenge;
    private boolean unlocked, foreground;
    private boolean setup;
    private android.net.Uri document;
    private boolean exporting, transferring;
    private String requestedSender;
    private LocalDate date;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable clock = new Runnable() {
        LocalDate last;
        @Override public void run() {
            LocalDate current = LocalDate.now(Debit.IST);
            if (unlocked && !setup && date == null && last != null && !last.equals(current)) render();
            last = current;
            handler.postDelayed(this, 30000);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll = new ScrollView(this);
        GradientDrawable glow = new GradientDrawable();
        glow.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        glow.setColors(new int[]{0xffafcf34,0xff165e35,0xff063821,DARK});
        glow.setGradientCenter(.98f,-.18f);
        glow.setGradientRadius(dp(550));
        scroll.setBackground(glow);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return insets;
        });
        root = column(18, Color.TRANSPARENT);
        root.addOnLayoutChangeListener((v,left,top,right,bottom,ol,ot,or,ob) -> {
            int side = Math.max(dp(16),(right-left-dp(720))/2);
            if (v.getPaddingLeft() != side) v.setPadding(side,dp(16),side,dp(30));
        });
        scroll.addView(root);
        setContentView(scroll);
        render();
    }

    @Override protected void onStart() {
        super.onStart();
        foreground = true;
        Alerts.prefs(this).registerOnSharedPreferenceChangeListener(this);
        handler.post(clock);
        render();
    }

    @Override protected void onStop() {
        foreground = false;
        handler.removeCallbacks(clock);
        Alerts.prefs(this).unregisterOnSharedPreferenceChangeListener(this);
        if (dialog != null) dialog.dismiss();
        lock();
        super.onStop();
    }

    @Override protected void onDestroy() {
        if (challenge != null) challenge.cancel();
        worker.shutdownNow();
        super.onDestroy();
    }

    private void lock() {
        unlocked = false;
        setup = false;
        date = null;
        render();
    }

    private void unlock() {
        if (challenge != null) return;
        int methods = BiometricManager.Authenticators.BIOMETRIC_STRONG |
                      BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        if (getSystemService(BiometricManager.class).canAuthenticate(methods) != BiometricManager.BIOMETRIC_SUCCESS) {
            say("Set up a secure phone lock first.");
            return;
        }
        challenge = new CancellationSignal();
        new BiometricPrompt.Builder(this).setTitle("Unlock Private Planner")
            .setAllowedAuthenticators(methods).build().authenticate(challenge, getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    challenge = null;
                    if (!foreground || isDestroyed()) return;
                    unlocked = true;
                    setup = Alerts.prefs(Home.this).getString("sender","").isEmpty();
                    render();
                    promptDocument();
                }
                @Override public void onAuthenticationError(int error, CharSequence message) {
                    challenge = null;
                }
            });
    }

    @Override public void onSharedPreferenceChanged(SharedPreferences prefs, String key) {
        if (unlocked && setup && "candidate".equals(key)) render();
        if (unlocked && !setup && ("refresh".equals(key) || "error".equals(key))) render();
    }

    private void render() {
        generation++;
        if (pending != null) pending.cancel(true);
        root.removeAllViews();
        TextView title = text(root, getString(R.string.app_name), 24, Color.WHITE);
        android.graphics.drawable.Drawable logo = getDrawable(R.drawable.mark);
        logo.setBounds(0,0,dp(33),dp(33));
        title.setCompoundDrawablesRelative(logo,null,null,null);
        title.setCompoundDrawablePadding(dp(10));
        title.setGravity(Gravity.CENTER_VERTICAL);
        if (!unlocked) {
            LinearLayout intro = column(22,PANEL);
            add(root,intro);
            text(intro, "Bank of Baroda · UPI", 17, LIME);
            text(intro, "Your daily payment report stays on this phone. No account or cloud sync.", 16, MUTED);
            button(intro, "Unlock", true, v -> unlock());
            return;
        }
        text(root, Alerts.active(this) ? "Capture on  ·  This phone only" :
            Alerts.listening(this) ? "Looking for a sender  ·  Capture off" : "Capture off", 14, LIME);
        if (transferring) text(root,"Processing encrypted records…",16,LIME);
        else if (setup) settings(); else report();
        button(root, "Lock now", false, v -> lock());
    }

    private void settings() {
        button(root, "View report", true, v -> { setup = false; render(); });
        text(root, "New SMS alerts", 22, Color.WHITE);
        text(root, "Totals include all recognized UPI debits and transfers. Refunds are excluded. Missing messages can leave gaps.", 15, MUTED);
        text(root, "Android allows this app to receive new SMS messages from all senders, including personal messages. We check the sender first. Only matching Bank of Baroda alerts are parsed for UPI debits.", 15, MUTED);
        text(root, "This phone stores the sender label, amount, alert date and time, available payee, estimated category and a duplicate check. No inbox history, full messages, uploads or automatic backups.", 15, MUTED);
        if (Alerts.listening(this)) {
            if (!Alerts.active(this)) text(root, "After your next bank SMS, return here to check the label. This first alert will not count.", 16, Color.WHITE);
            button(root, Alerts.active(this) ? "Stop receiving alerts" : "Stop looking", true, v -> { Alerts.enable(this,false); render(); });
        } else {
            String candidate = Alerts.prefs(this).getString("candidate","");
            if (candidate.isEmpty()) {
                text(root, "Unsure of the sender? Look for the next likely bank label on this phone. Only the label is saved. Confirm it here before tracking begins.", 15, MUTED);
                button(root, "Find sender from next SMS", false, v -> requestCapture(""));
            } else {
                text(root, "Possible sender  ·  " + candidate, 18, LIME);
                text(root, "Check this against your bank SMS. A sender label alone cannot prove who sent it. Confirm below to count future payments.", 15, MUTED);
                button(root, "Look again", false, v -> requestCapture(""));
            }
            text(root, "Sender label from your bank SMS", 16, Color.WHITE);
            EditText sender = new EditText(this);
            sender.setSingleLine();
            sender.setHint("Example only: XX-BOBSMS-S");
            sender.setText(candidate.isEmpty() ? Alerts.prefs(this).getString("sender","") : candidate);
            sender.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
            add(root,sender);
            button(root, "Allow new payment alerts", true, v -> {
                String label = Debit.sender(sender.getText().toString());
                if (label.isEmpty()) {
                    say("Use the bank sender label, not a number or message.");
                    return;
                }
                requestCapture(label);
            });
        }
        text(root, "You can revoke SMS access in Android settings. Anyone who can unlock this phone can unlock this app. Uninstalling it removes the records.", 14, MUTED);

        text(root,"Backup & transfer",20,Color.WHITE);
        text(root,"Choose where to save an encrypted file. Keep the password separately. Restore requires an empty ledger. To copy expenses to the web planner, open Import there.",15,MUTED);
        button(root,"Create encrypted backup",false,v -> chooseDocument(true));
        button(root,"Restore to empty ledger",false,v -> chooseDocument(false));
        button(root,"Erase local records",false,v -> confirm("Erase all records on this phone and stop capture? This cannot be undone.", () -> {
            Alerts.enable(this,false);
            try {
                Book.clear(this);
                Alerts.prefs(this).edit().clear().apply();
                lock();
            } catch (Exception error) { say("Could not finish erasing local data."); }
        }));
    }

    private void chooseDocument(boolean save) {
        Intent intent = new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(save ? "application/octet-stream" : "*/*");
        if (save) intent.putExtra(Intent.EXTRA_TITLE,"Planner-" + LocalDate.now(Debit.IST) + ".pln");
        try { startActivityForResult(intent,save ? 50 : 51); }
        catch (ActivityNotFoundException e) { say("No file picker available."); }
    }

    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if ((code!=50 && code!=51) || result!=RESULT_OK || data==null) return;
        document = data.getData();
        exporting = code==50;
        if (unlocked) promptDocument();
        else say("Unlock again to continue with the chosen file.");
    }

    private void promptDocument() {
        if (document==null || !unlocked) return;
        android.net.Uri uri = document;
        document = null;
        boolean save = exporting;
        LinearLayout form = column(16,PANEL);
        text(form,"Use 12–256 characters. A lost password cannot be recovered.",14,MUTED);
        EditText pass = field(form,"Backup password","");
        int mask = android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD;
        pass.setInputType(mask);
        EditText repeat = save ? field(form,"Repeat password","") : null;
        if (save) repeat.setInputType(mask);
        AlertDialog prompt = new AlertDialog.Builder(this).setTitle(save ? "Encrypt backup" : "Preview backup")
            .setView(form).setNegativeButton("Cancel",null).setPositiveButton("Continue",null).create();
        dialog = prompt;
        prompt.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        prompt.show();
        prompt.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            if (!unlocked) return;
            if (pass.length()<12 || pass.length()>256 ||
                (save && !android.text.TextUtils.equals(pass.getText(),repeat.getText()))) {
                say("Check password length and spelling.");
                return;
            }
            char[] chars = new char[pass.length()];
            pass.getText().getChars(0,chars.length,chars,0);
            pass.setText("");
            if (save) repeat.setText("");
            prompt.dismiss();
            transfer(uri,chars,save,null);
        });
    }

    private void transfer(android.net.Uri uri,char[] pass,boolean save,JSONArray confirmed) {
        transferring = true;
        render();
        worker.execute(() -> {
            try {
                if (confirmed!=null) {
                    Book.restore(this,confirmed);
                    finishTransfer("Payments restored. Capture settings were unchanged.");
                } else if (save) {
                    JSONArray rows = Book.exportRows(this);
                    if (rows.length()==0) { finishTransfer("No payments to back up."); return; }
                    Book.validate(rows);
                    byte[] bytes = Archive.crypt(true,pass,rows.toString().getBytes(StandardCharsets.UTF_8));
                    try (OutputStream out = getContentResolver().openOutputStream(uri,"wt")) {
                        out.write(bytes);
                    }
                    finishTransfer("Encrypted backup saved · " + rows.length() + " records");
                } else {
                    byte[] bytes;
                    try (InputStream in = getContentResolver().openInputStream(uri)) { bytes = Archive.read(in); }
                    JSONArray rows = new JSONArray(new String(Archive.crypt(false,pass,bytes),StandardCharsets.UTF_8));
                    long total = Book.validate(rows);
                    handler.post(() -> {
                        transferring = false;
                        if (!foreground || !unlocked || isDestroyed()) return;
                        render();
                        confirm("Restore " + rows.length() + " records? Counted spending is " + money(total)
                            + ". Only an empty ledger can be restored.",() -> transfer(null,null,false,rows));
                    });
                }
            } catch (Exception e) {
                finishTransfer(confirmed!=null ? "Restore failed. Only empty ledgers can be restored."
                    : save ? "Could not create backup. Discard the incomplete file."
                    : "Check your password and backup file.");
            } finally { if (pass!=null) Arrays.fill(pass,'\0'); }
        });
    }

    private void finishTransfer(String message) {
        handler.post(() -> {
            transferring = false;
            if (foreground && unlocked && !isDestroyed()) { render(); say(message); }
        });
    }

    private void requestCapture(String label) {
        requestedSender = label;
        if (checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED) enable();
        else requestPermissions(new String[]{Manifest.permission.RECEIVE_SMS}, 1);
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != 1 || !unlocked || requestedSender == null) return;
        if (results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED) enable();
        else say("SMS access unavailable. Capture stays off.");
    }

    private void enable() {
        Alerts.prefs(this).edit().putString("sender", requestedSender).remove("candidate").apply();
        Alerts.enable(this,true);
        setup = requestedSender.isEmpty();
        requestedSender = null;
        date = null;
        render();
    }

    private final java.util.concurrent.ExecutorService worker = java.util.concurrent.Executors.newSingleThreadExecutor();
    private java.util.concurrent.Future<?> pending;
    private int generation;
    private Periods.Mode mode = Periods.Mode.Daily;
    private boolean byPayee;

    private void report() {
        LocalDate today = LocalDate.now(Debit.IST);
        Periods stats = new Periods(mode, date == null ? today : date);
        LinearLayout tabs = new LinearLayout(this);
        add(root,tabs);
        for (Periods.Mode choice : Periods.Mode.values()) {
            option(tabs, choice.name(), choice == mode, v -> {
                if (choice != mode) { mode = choice; date = null; render(); }
            });
        }
        LinearLayout nav = new LinearLayout(this);
        add(root,nav);
        Button prev = option(nav, "‹", false, v -> { date = stats.move(-1); render(); });
        prev.setContentDescription("Previous period");
        Button pick = option(nav, stats.title(), false, v -> {
            LocalDate d = stats.selected;
            dialog = new DatePickerDialog(this, (picker,y,m,day) -> {
                if (!unlocked) return;
                LocalDate chosen = LocalDate.of(y,m+1,day);
                date = chosen.isAfter(today) ? null : chosen;
                render();
            }, d.getYear(),d.getMonthValue()-1,d.getDayOfMonth());
            dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            dialog.show();
        });
        ((LinearLayout.LayoutParams)pick.getLayoutParams()).weight = 3f;
        Button next = option(nav, "›", false, v -> { date = stats.move(1); render(); });
        next.setContentDescription("Next period");
        next.setEnabled(!stats.move(1).isAfter(today));
        next.setAlpha(next.isEnabled() ? 1f : .45f);
        if (stats.end.isBefore(today.plusDays(1))) {
            button(root, "Back to current period", false, v -> { date = null; render(); });
        }
        LinearLayout card = column(0,Color.TRANSPARENT);
        add(root,card);
        text(card,"Loading spending…",16,MUTED);
        final int request = generation;
        pending = worker.submit(() -> {
            try {
                Book.summarize(getApplicationContext(), stats);
                handler.post(() -> {
                    if (generation != request || !unlocked || !foreground) return;
                    card.removeAllViews();
                    drawReport(card,stats);
                });
            } catch (Exception failure) {
                handler.post(() -> {
                    if (generation != request || !unlocked || !foreground) return;
                    card.removeAllViews();
                    text(card,"Could not open the encrypted report.",16,Color.WHITE);
                });
            }
        });
        if (Alerts.prefs(this).getBoolean("error",false))
            text(root, "An alert could not be processed. Check your bank statement.", 15, 0xffffbc87);
        Button privacy = button(root,"Capture & privacy",false,v -> { setup = true; render(); });
        pill(privacy,BLUE,Color.WHITE);
    }

    private Button option(LinearLayout parent,String label,boolean active,View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(14);
        b.setPadding(dp(3),0,dp(3),0);
        b.setAllCaps(false);
        b.setSelected(active);
        pill(b,active ? LIME : FIELD,active ? DARK : Color.WHITE);
        b.setOnClickListener(action);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0,-2,1f);
        lp.setMargins(dp(2),0,dp(2),0);
        parent.addView(b,lp);
        return b;
    }

    private void drawReport(LinearLayout card, Periods stats) {
        text(card,"Total spent",17,Color.WHITE);
        TextView amount = text(card,money(stats.total),46,Color.WHITE);
        amount.setTypeface(getResources().getFont(R.font.urbanist_300light));
        amount.setMaxLines(1);
        amount.setAutoSizeTextTypeUniformWithConfiguration(18,46,1,android.util.TypedValue.COMPLEX_UNIT_SP);
        text(card,"✦  " + stats.count + (stats.count == 1 ? " payment" : " payments"),15,LIME);
        if (stats.mode == Periods.Mode.Daily)
            button(card,"+  Add payment",true,v -> edit(stats,null));
        LinearLayout plot = column(16,PANEL);
        add(card,plot);
        String heading = switch (stats.mode) {
            case Daily -> "Last 7 days";
            case Monthly -> "By day";
            case Yearly -> "By month";
        };
        text(plot,heading,18,Color.WHITE);
        long peak = Arrays.stream(stats.bars).max().orElse(0);
        View graph = new SpendingChart(this, stats);
        StringBuilder description = new StringBuilder(heading);
        for (int i=0;i<stats.bars.length;i++) {
            if (stats.bars[i] == 0) continue;
            LocalDate day = stats.mode == Periods.Mode.Yearly ? stats.first.plusMonths(i) : stats.first.plusDays(i);
            description.append(", ").append(day).append(" ").append(money(stats.bars[i]));
        }
        graph.setContentDescription(description.toString());
        add(plot,graph);
        if (peak > 0) text(plot,"Peak " + money(peak),14,MUTED);
        if (stats.count == 0) {
            text(card,"No payments counted for this period.",16,MUTED);
            payments(card,stats);
            return;
        }
        LinearLayout breakdown = column(16,PANEL);
        add(card,breakdown);
        text(breakdown,"Breakdown",18,Color.WHITE);
        LinearLayout tabs = new LinearLayout(this);
        add(breakdown,tabs);
        LinearLayout list = column(0,PANEL);
        add(breakdown,list);
        for (String label : new String[]{"Category","Payee"}) {
            boolean payee = label.equals("Payee");
            option(tabs,label,payee == byPayee,v -> {
                byPayee = payee;
                card.removeAllViews();
                drawReport(card,stats);
            });
        }
        (byPayee ? stats.payees : stats.categories).entrySet().stream()
            .sorted(Map.Entry.<String,Long>comparingByValue().reversed())
            .forEach(entry -> {
                text(list,entry.getKey() + "   " + money(entry.getValue()),16,Color.WHITE);
                ProgressBar bar = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
                bar.setMax(1000);
                bar.setProgress((int)Math.round(1000.0 * entry.getValue()/stats.total));
                bar.setProgressTintList(android.content.res.ColorStateList.valueOf(list.getChildCount()%4==1 ? LIME : BLUE));
                add(list,bar);
            });
        payments(card,stats);
    }

    private void payments(LinearLayout card, Periods stats) {
        if (stats.mode != Periods.Mode.Daily) {
            text(card,"Open Daily to add or correct payments.",14,MUTED);
            return;
        }
        text(card,"Payments · " + stats.title(),18,Color.WHITE);
        if (stats.entries.isEmpty()) return;
        text(card,"Tap a payment to correct it or exclude it from totals.",14,MUTED);
        for (Entry row : stats.entries) {
            String source = row.manual ? "Manual" : "SMS · " + row.time;
            if (stats.possibleMatch(row)) source += " · Possible duplicate";
            button(card,(row.excluded ? "Excluded · " : "") + row.name + "   " + money(row.paise)
                + "\n" + row.category + " · " + source,false,v -> edit(stats,row));
        }
    }

    private EditText field(LinearLayout form,String label,String value) {
        EditText input = new EditText(this);
        input.setSingleLine();
        input.setTypeface(getResources().getFont(R.font.urbanist_400regular));
        input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        input.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        input.setHint(label);
        input.setContentDescription(label);
        input.setText(value);
        add(form,input);
        return input;
    }

    private void edit(Periods stats, Entry old) {
        LinearLayout form = column(16,PANEL);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(form);
        text(form,stats.title(),16,LIME);
        EditText amount = field(form,"Amount in ₹",old == null ? "" : BigDecimal.valueOf(old.paise,2).toPlainString());
        amount.setInputType(android.text.InputType.TYPE_CLASS_NUMBER | android.text.InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText name = field(form,"Payee",old == null ? "" : old.name);
        EditText category = field(form,"Category (blank for automatic)",old == null ? "" : old.category);
        CheckBox exclude = new CheckBox(this);
        exclude.setText(R.string.exclude);
        if (old != null) {
            exclude.setChecked(old.excluded);
            add(form,exclude);
        } else {
            text(form,"Check for a matching SMS first. A delayed alert can count this payment twice.",14,MUTED);
        }
        TextView error = new TextView(this);
        error.setTextColor(0xffffbc87);
        add(form,error);
        AlertDialog editor = new AlertDialog.Builder(this).setTitle(old == null ? "Add payment" : "Edit payment")
            .setView(scroll).setNegativeButton("Cancel",null).setPositiveButton("Save",null).create();
        dialog = editor;
        editor.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        editor.show();
        Button save = editor.getButton(AlertDialog.BUTTON_POSITIVE);
        save.setOnClickListener(v -> {
            if (!unlocked || !foreground) return;
            Entry row;
            try {
                row = Entry.edit(old,amount.getText().toString(),name.getText().toString(),
                    category.getText().toString(),exclude.isChecked());
            } catch (IllegalArgumentException invalid) {
                error.setText(invalid.getMessage());
                return;
            }
            save.setEnabled(false);
            editor.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(false);
            editor.setCancelable(false);
            worker.execute(() -> {
                try {
                    Book.write(getApplicationContext(),stats.selected,row);
                    handler.post(() -> {
                        if (!editor.isShowing()) return;
                        editor.dismiss();
                        if (foreground && unlocked) render();
                    });
                } catch (Exception failure) {
                    handler.post(() -> {
                        if (!editor.isShowing()) return;
                        error.setText(R.string.save_error);
                        save.setEnabled(true);
                        editor.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(true);
                        editor.setCancelable(true);
                    });
                }
            });
        });
    }

    private void confirm(String question, Runnable action) {
        dialog = new AlertDialog.Builder(this).setMessage(question).setNegativeButton("Cancel",null)
            .setPositiveButton("Confirm",(d,w) -> { if (unlocked) action.run(); }).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
    }
    private String money(long paise) {
        return NumberFormat.getCurrencyInstance(new Locale("en","IN")).format(BigDecimal.valueOf(paise,2));
    }
    private void say(String message) { Toast.makeText(this,message,Toast.LENGTH_LONG).show(); }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout column(int padding,int color) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(padding);
        box.setPadding(p,p,p,p);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(25));
        if (color == PANEL) bg.setStroke(dp(1),0x18ffffff);
        box.setBackground(bg);
        return box;
    }
    private void add(LinearLayout parent, View child) {
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-1,-2);
        layout.topMargin = dp(10);
        parent.addView(child,layout);
    }
    private TextView text(LinearLayout parent,String title,int size,int color) {
        TextView label = new TextView(this);
        label.setTextSize(size);
        label.setTextColor(color);
        label.setText(title);
        label.setTypeface(getResources().getFont(size >= 17 ? R.font.urbanist_500medium : R.font.urbanist_400regular));
        label.setLineSpacing(0,1.1f);
        add(parent,label);
        return label;
    }
    private void pill(Button b,int fill,int ink) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(28));
        shape.setStroke(dp(1),0x30ffffff);
        b.setMinHeight(dp(48));
        b.setMinimumHeight(dp(48));
        b.setBackgroundTintList(null);
        b.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x40ffffff),shape,null));
        b.setTextColor(ink);
        b.setTypeface(getResources().getFont(R.font.urbanist_500medium));
        b.setLetterSpacing(0);
        b.setStateListAnimator(null);
    }
    private Button button(LinearLayout parent,String title,boolean primary,View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setPadding(dp(16),dp(12),dp(16),dp(12));
        pill(b,primary ? LIME : FIELD,primary ? DARK : Color.WHITE);
        b.setOnClickListener(action);
        add(parent,b);
        return b;
    }
}
