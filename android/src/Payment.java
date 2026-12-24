package in.personalplanner.review;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.regex.*;

final class Payment {
    static String provider(String pkg) {
        if ("com.phonepe.app".equals(pkg)) return "PhonePe";
        if ("com.google.android.apps.nbu.paisa.user".equals(pkg)) return "Google Pay";
        return null;
    }

    private static final Pattern EXCLUDE = Pattern.compile(
        "\\b(otp|pin|password|code|verify|verification|request\\w*|collect|pending|processing|failed|unsuccessful|declined|refund\\w*|revers\\w*|cancel\\w*|cashback|reward\\w*|win|offer|mandate|autopay|due|reminder|scheduled|initiated|blocked|unsuccessful|not|never|suspicious|attempt\\w*)\\b");
    private static final Pattern MONEY = Pattern.compile(
        "(?:₹|\\binr\\b|\\brs\\.?)\\s*((?:\\d{1,3}(?:,\\d{2})*,\\d{3}|\\d{1,9})(?:\\.\\d{1,2})?)(?![\\d,]|\\.\\d)");
    private static final Pattern CREDIT = Pattern.compile("\\b(received|credited|sent you|paid you)\\b");
    private static final Pattern DEBIT = Pattern.compile("\\b(paid|sent|debited|payment successful|payment of .+ successful)\\b");

    final long paise;
    final boolean incoming;
    final String name;
    Payment(long value, boolean credit, String party) {
        paise = value;
        incoming = credit;
        name = party;
    }

    static Payment parse(String raw) {
        if (raw == null || raw.length() > 800) return null;
        String clean = raw.replaceAll("[\\p{Cf}\\p{Z}\\s]+", " ").trim();
        String text = clean.toLowerCase(Locale.ROOT);
        if (EXCLUDE.matcher(text).find()) return null;
        Matcher m = MONEY.matcher(text);
        if (!m.find()) return null;
        long amount = new BigDecimal(m.group(1).replace(",", "")).movePointRight(2).longValueExact();
        if (amount <= 0 || amount > 1000000000L || m.find()) return null;
        boolean credit = CREDIT.matcher(text).find();
        boolean debit = DEBIT.matcher(text.replaceAll("\\b(sent|paid) you\\b", "")).find();
        if (credit == debit) return null;
        // Never keep the notification body, identifiers, links or account numbers.
        Matcher party = Pattern.compile("(?i)\\b" + (credit ? "from" : "to") +
            " ([\\p{L} .&'-]{2,42})(?=$|[,:!]|\\s(?:via|on|at|using|upi|ref|from|to)\\b)").matcher(clean);
        String name = party.find() ? party.group(1).split("(?i)\\s(?:via|on|at|using|upi|ref|from|to)\\b")[0].trim() : "";
        return new Payment(amount, credit, name);
    }
}
