package in.personalplanner.privateledger;

import java.math.BigDecimal;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.regex.*;

final class Debit {
    static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final Pattern SENDER = Pattern.compile("(?:[A-Z]{2}-)?([A-Z]{6})(?:-[STPG])?");
    private static final Pattern IGNORE = Pattern.compile(
        "(?i)\\b(otp|password|passcode|pin|one.time|verification|auth code|requested|request|pending|processing|fail\\w*|declined|rejected|unsuccessful|revers\\w*|refun\\w*|cancel\\w*|blocked|reminder|scheduled|will be|to be|not (?:been )?(?:debited|paid|sent|transferred|successful)|attempt\\w*|collect|mandate|initiated)\\b");
    private static final Pattern AMOUNT = Pattern.compile(
        "(?i)(?:₹|\\bINR|\\bRs\\.?)\\s*((?:\\d{1,2}(?:,\\d{2})+,\\d{3}|\\d{1,3}(?:,\\d{3})+|\\d{1,9})(?:\\.\\d{1,2})?)(?!\\d|[.,]\\d)");
    private static final Pattern DEBIT = Pattern.compile("(?i)\\b(?:debited|debit of|dr\\.? from|paid|sent|transferred)\\b");
    private static final Pattern REF = Pattern.compile(
        "(?i)\\b(?:UPI[ /:-]*(?:ref(?:erence)?|txn|transaction|rrn)?|UTR|RRN|Ref)(?:[.\\s]*(?:no|number|id))?[.\\s:/#-]*(\\d{12})\\b");
    private static final Pattern NAME = Pattern.compile(
        "(?i)\\b(?:to|at|merchant:?)\\s+([\\p{L} .&'-]{2,48}?)(?=\\s+(?:via|by|on|using|through|upi|ref|txn|utr|if|at|avl|available|rrn|vpa)\\b|[.,;(/]|$)");
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);
    final long paise;
    final String name, reference, category, time, date;

    private Debit(long amount, String payee, String ref, Instant received) {
        paise = amount;
        name = payee;
        reference = ref;
        category = category(payee);
        date = received.atZone(IST).toLocalDate().toString();
        time = received.atZone(IST).format(CLOCK);
    }

    static String sender(String raw) {
        if (raw == null) return "";
        Matcher m = SENDER.matcher(raw.trim().toUpperCase(Locale.ROOT));
        if (!m.matches()) return "";
        String value = m.group(1);
        return value.contains("BOB") || value.equals("BARODA") ? value : "";
    }

    static Debit parse(String raw, Instant received) {
        if (raw == null || raw.length() > 1000) return null;
        String s = raw.replaceAll("[\\p{Cf}\\p{Z}\\s]+", " ").trim();
        if (IGNORE.matcher(s).find()) return null;
        if (Pattern.compile("(?i)\\b(?:will|may|might|could|would|not|never)\\s+(?:(?:have|be|been|get|getting)\\s+)*(?:debited|paid|sent|transferred)\\b")
                .matcher(s).find()) return null;
        String transaction = s.split("(?i)\\b(?:avl|avail|available|bal|balance|if not|if you|call)\\b", 2)[0];
        if (!Pattern.compile("(?i)(?<!@)\\bUPI\\b").matcher(transaction).find()) return null;
        Matcher verb = DEBIT.matcher(transaction);
        if (!verb.find()) return null;
        int start = verb.start();
        if (verb.find() || s.substring(0, start).matches("(?i).*\\b(credited|received)\\b.*")) return null;
        Matcher m = AMOUNT.matcher(transaction);
        if (!m.find() || Math.abs(m.start() - start) > 70) return null;
        long value = new BigDecimal(m.group(1).replace(",", "")).movePointRight(2).longValueExact();
        if (m.find() || value < 1 || value > 1000000000L) return null;
        Matcher party = NAME.matcher(transaction);
        String payee = "Unknown payee";
        if (party.find()) {
            String candidate = party.group(1).trim();
            if (!candidate.matches("(?i)(upi|vpa|bank|a|ac|account|your account|inr|rs|a c|xx+)") &&
                    !transaction.substring(party.end(1)).matches("^\\.[\\w.-]+@.*")) payee = candidate;
        }
        Matcher ref = REF.matcher(s);
        return new Debit(value, payee, ref.find() ? ref.group(1) : "", received);
    }

    String identity(long stamp) {
        return reference.isEmpty() ? "seen:" + stamp + ":" + paise + ":" + name : "ref:" + reference;
    }

    static String category(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.matches(".*(blinkit|zepto|instamart|big ?basket|dmart|grocer|supermarket).*")) return "Groceries";
        if (lower.matches(".*(swiggy|zomato|restaurant|food|cafe|coffee|pizza|bakery).*")) return "Food & dining";
        if (lower.matches(".*(uber|ola cabs|rapido|irctc|metro|fuel|petrol|fastag).*")) return "Transport";
        if (lower.matches(".*(pharmacy|hospital|clinic|medical).*")) return "Health";
        if (lower.matches(".*(electricity|airtel|\\bjio|bsnl|recharge|broadband).*")) return "Bills";
        if (lower.matches(".*(amazon|myntra|flipkart|meesho|ajio).*")) return "Shopping";
        return "Other";
    }
}
