package in.personalplanner.privateledger;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.security.keystore.*;
import android.util.Base64;
import java.security.*;
import java.time.LocalDate;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.JSONObject;
import org.json.JSONArray;

final class Book {
    private static final String ALIAS = "private-planner-v1";
    private static final String MAC = ALIAS + "-index";

    private static SQLiteDatabase open(Context c) {
        SQLiteDatabase db = c.openOrCreateDatabase("book", Context.MODE_PRIVATE, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, day TEXT, iv BLOB, body BLOB)");
        db.execSQL("CREATE INDEX IF NOT EXISTS by_day ON payments(day)");
        return db;
    }

    // Keys stay in Android Keystore. Background delivery needs to be able to
    // encrypt new records while the screen is off. The UI authenticates separately.
    private static synchronized SecretKey key(boolean index) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        String alias = index ? MAC : ALIAS;
        if (ks.containsAlias(alias)) return (SecretKey) ks.getKey(alias, null);
        KeyGenerator generator = KeyGenerator.getInstance(index ? "HmacSHA256" : "AES", "AndroidKeyStore");
        KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(alias,
            index ? KeyProperties.PURPOSE_SIGN : KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT);
        if (!index) spec.setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE);
        generator.init(spec.setKeySize(256).build());
        return generator.generateKey();
    }

    private static String tag(String value) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(key(true));
        return Base64.encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    private static String portable(String identity) throws Exception {
        return Base64.encodeToString(MessageDigest.getInstance("SHA-256")
            .digest(identity.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    static synchronized void add(Context c, Debit d, long stamp) throws Exception {
        String identity = d.identity(stamp);
        try (SQLiteDatabase db = open(c)) {
            // Check the initial trial's identifier too, before inserting in the portable format.
            try (Cursor old = db.rawQuery("SELECT id FROM payments WHERE id=?",new String[]{tag(identity)})) {
                if (old.moveToFirst()) return;
            }
            insert(db,LocalDate.parse(d.date),new Entry(null,d.name,d.category,d.time,d.paise,
                false,false,!d.reference.isEmpty()),portable(identity),true);
        }
    }

    private static ContentValues encode(String id,String day,JSONObject item) throws Exception {
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.ENCRYPT_MODE, key(false));
        aes.updateAAD((day + id).getBytes(StandardCharsets.UTF_8));
        byte[] body = aes.doFinal(item.toString().getBytes(StandardCharsets.UTF_8));
        ContentValues values = new ContentValues();
        values.put("iv",aes.getIV());
        values.put("body",body);
        return values;
    }

    private static JSONObject decode(Cursor result,SecretKey secret) throws Exception {
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.DECRYPT_MODE,secret,new GCMParameterSpec(128,result.getBlob(1)));
        aes.updateAAD((result.getString(3)+result.getString(0)).getBytes(StandardCharsets.UTF_8));
        return new JSONObject(new String(aes.doFinal(result.getBlob(2)),StandardCharsets.UTF_8));
    }

    private static JSONObject json(LocalDate date,Entry row,String token) throws Exception {
        return new JSONObject().put("paise", row.paise).put("name", row.name)
            .put("time", row.time).put("category", row.category).put("hasRef", row.hasRef)
            .put("manual",row.manual).put("excluded",row.excluded).put("date",date.toString()).put("token",token);
    }

    private static void insert(SQLiteDatabase db,LocalDate date,Entry row,String token,boolean alert) throws Exception {
        String id = tag("entry:" + token), day = tag("day:" + date);
        ContentValues values = encode(id,day,json(date,row,token));
        values.put("id",id);
        values.put("day",day);
        if (alert) db.insertWithOnConflict("payments",null,values,SQLiteDatabase.CONFLICT_IGNORE);
        else db.insertOrThrow("payments",null,values);
    }

    static synchronized void write(Context c, LocalDate date, Entry row) throws Exception {
        try (SQLiteDatabase db = open(c)) {
            if (row.id == null) {
                insert(db,date,row,portable("manual:" + UUID.randomUUID()),false);
                return;
            }
            String day = tag("day:" + date);
            String[] args = {row.id,day};
            String token;
            try (Cursor prior = db.rawQuery("SELECT id,iv,body,day FROM payments WHERE id=? AND day=?",args)) {
                if (!prior.moveToFirst()) throw new IllegalStateException();
                token = decode(prior,key(false)).optString("token",row.id);
            }
            ContentValues values = encode(row.id,day,json(date,row,token));
            if (db.update("payments",values,"id=? AND day=?",args) != 1) {
                throw new IllegalStateException("Payment unavailable");
            }
        }
    }

    static void summarize(Context c, Periods stats) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(key(true));
        Map<String,LocalDate> dates = new HashMap<>();
        LocalDate today = LocalDate.now(Debit.IST);
        for (LocalDate d = stats.first; d.isBefore(stats.end) && !d.isAfter(today); d = d.plusDays(1)) {
            if (Thread.interrupted()) throw new InterruptedException();
            byte[] digest = mac.doFinal(("day:" + d).getBytes(StandardCharsets.UTF_8));
            dates.put(Base64.encodeToString(digest, Base64.NO_WRAP), d);
        }
        String params = String.join(",", Collections.nCopies(dates.size(), "?"));
        try (SQLiteDatabase db = open(c);
             Cursor result = db.rawQuery("SELECT id,iv,body,day FROM payments WHERE day IN (" + params + ") ORDER BY rowid DESC",
                     dates.keySet().toArray(new String[0]))) {
            if (result.getCount() == 0) return;
            SecretKey secret = key(false);
            while (result.moveToNext()) {
                if (Thread.interrupted()) throw new InterruptedException();
                String id = result.getString(0);
                String day = result.getString(3);
                JSONObject item = decode(result,secret);
                new Entry(id,item.getString("name"),item.getString("category"),item.getString("time"),
                    item.getLong("paise"),item.optBoolean("manual"),item.optBoolean("excluded"),
                    item.optBoolean("hasRef")).includeIn(stats,dates.get(day));
            }
        }
    }

    static JSONArray exportRows(Context c) throws Exception {
        JSONArray rows = new JSONArray();
        SecretKey secret = key(false);
        Map<String,String> legacy = new HashMap<>();
        LocalDate cursor = LocalDate.now(Debit.IST);
        try (SQLiteDatabase db = open(c);
             Cursor result = db.rawQuery("SELECT id,iv,body,day FROM payments ORDER BY rowid",null)) {
            while (result.moveToNext()) {
                JSONObject item = decode(result,secret);
                if (!item.has("date")) {
                    while (!legacy.containsKey(result.getString(3))) {
                        if (cursor.getYear()<2020 || Thread.interrupted()) throw new IllegalStateException();
                        legacy.put(tag("day:" + cursor),cursor.toString());
                        cursor = cursor.minusDays(1);
                    }
                    item.put("date",legacy.get(result.getString(3))).put("token",result.getString(0));
                }
                rows.put(item);
                if (rows.length()>20000) throw new IllegalStateException();
            }
        }
        return rows;
    }

    static long validate(JSONArray rows) throws Exception {
        if (rows.length()==0 || rows.length()>20000) throw new IllegalArgumentException();
        Set<String> tokens = new HashSet<>();
        long total = 0;
        for (int i=0;i<rows.length();i++) {
            JSONObject item = rows.getJSONObject(i);
            String token = item.getString("token");
            LocalDate date = LocalDate.parse(item.getString("date"));
            long amount = item.getLong("paise");
            if (!token.matches("[a-zA-Z0-9+/]{43}=") || !tokens.add(token) ||
                date.isAfter(LocalDate.now(Debit.IST)) || date.getYear()<1900 ||
                amount<1 || amount>1000000000L || item.getString("name").trim().isEmpty() ||
                item.getString("name").length()>64 || item.getString("category").length()>40 ||
                item.getString("time").length()>32) throw new IllegalArgumentException();
            if (!item.optBoolean("excluded")) total += amount;
        }
        return total;
    }

    static synchronized void restore(Context c,JSONArray rows) throws Exception {
        validate(rows);
        try (SQLiteDatabase db = open(c)) {
            db.beginTransaction();
            try {
                if (android.database.DatabaseUtils.queryNumEntries(db,"payments")!=0)
                    throw new IllegalStateException("Restore requires an empty ledger");
                for (int i=0;i<rows.length();i++) {
                    JSONObject item = rows.getJSONObject(i);
                    Entry row = new Entry(null,item.getString("name"),item.getString("category"),
                        item.getString("time"),item.getLong("paise"),item.optBoolean("manual"),
                        item.optBoolean("excluded"),item.optBoolean("hasRef"));
                    insert(db,LocalDate.parse(item.getString("date")),row,item.getString("token"),false);
                }
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
        }
    }

    static synchronized void clear(Context c) throws Exception {
        c.deleteDatabase("book");
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        ks.deleteEntry(ALIAS);
        ks.deleteEntry(MAC);
    }
}
