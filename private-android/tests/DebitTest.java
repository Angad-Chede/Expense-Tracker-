package in.personalplanner.privateledger;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;

public class DebitTest {
    private static int count;
    private static final Instant WHEN = Instant.parse("2026-08-15T18:35:00Z");

    private static void check(Object actual, Object expected) {
        if (!Objects.equals(actual, expected))
            throw new AssertionError("Check " + (count+1) + " expected " + expected + " got " + actual);
        count++;
    }

    public static void main(String[] args) {
        check(Debit.sender("xx-bobsms-s"), "BOBSMS");
        check(Debit.sender("BOBSMS"), "BOBSMS");
        check(Debit.sender("AA-BARODA-T"), "BARODA");
        for (String bad : new String[]{null, "", "1234567890", "MYBANK", "XX-BOBSMS-S-extra", "BOB"})
            check(Debit.sender(bad), "");
        String paid = "Rs.250.50 debited from A/c XX00 and credited to City Cafe via UPI Ref No. 123456789012. Avl Bal Rs. 5000.00 -BOB";
        Debit d = Debit.parse(paid, WHEN);
        check(d.paise, 25050L);
        check(d.name, "City Cafe");
        check(d.category, "Food & dining");
        check(d.date, "2026-08-16");
        check(d.time, "12:05 AM");
        check(d.reference, "123456789012");
        check(d.identity(1), Debit.parse(paid, WHEN.plusSeconds(120)).identity(2));
        check(d.identity(1).equals(Debit.parse(paid.replace("123456789012","123456789013"),WHEN).identity(1)),false);
        Debit noRef = Debit.parse("INR 1,23,456.78 Dr. from A/c XX00 & Cr. to Metro via UPI", WHEN);
        check(noRef.paise, 12345678L);
        check(noRef.category, "Transport");
        check(noRef.reference, "");
        check(noRef.identity(1),noRef.identity(1));
        check(noRef.identity(1).equals(noRef.identity(2)),false);
        check(Debit.parse("₹1 paid to AJIO via UPI",WHEN).category,"Shopping");
        check(Debit.parse("Rs 10 sent to name.surname@upi via UPI",WHEN).name,"Unknown payee");
        check(Debit.parse("Account debited by INR 199 for UPI Ref. No. 123456789012",WHEN).reference, "123456789012");
        check(Debit.parse("Rs. 98 debited via UPI. If not you call bank",WHEN).paise,9800L);
        for (String reject : new String[]{"OTP","one time password","UPI PIN","failed","reversed","pending",
                "collect","declined","refund","requested","processing","mandate","cancelled","unsuccessful"})
            check(Debit.parse(reject + " " + paid, WHEN), null);
        for (String bad : new String[]{null,"","₹80 credited via UPI","₹70 debited via NEFT","₹0 debited via UPI",
                "INR 22.456 debited for UPI","₹33.30 and ₹5 paid via UPI","Rs 3,88 debited via UPI",
                "UPI Rs 50 may get debited", "UPI INR 40 will get debited", "Rs 10 not be paid via UPI",
                "Your account has not been debited for UPI Rs 200", "UPI debited. Balance INR 5000",
                "UPI Rs 500 will be debited tomorrow", "Rs 5 received via UPI. Sender debited",
                "₹400 credited via UPI. Call if debited", "UPI debited INR 99999999999999"})
            check(Debit.parse(bad, WHEN),null);
        LocalDate march = LocalDate.of(2024,3,1);
        Periods day = new Periods(Periods.Mode.Daily,march);
        Periods month = new Periods(Periods.Mode.Monthly,march.minusDays(1));
        Periods year = new Periods(Periods.Mode.Yearly,march);
        for (Periods p : new Periods[]{day,month,year}) {
            p.record(march.minusDays(61),8000,"Transport","Bus");
            p.record(march.minusDays(29),2000,"Food","A");
            p.record(march.minusDays(1),3000,"Food","A");
            p.record(march,4000,"Food","B");
            p.record(march,1020,"Other","C");
        }
        check(day.total,5020L);
        check(day.count,2);
        check(day.bars[5],3000L);
        check(day.bars[6],5020L);
        check(day.payees.get("B"),4000L);
        check(month.bars.length,29);
        check(month.bars[28],3000L);
        check(month.total,5000L);
        check(month.payees.get("A"),5000L);
        check(month.move(1),march);
        check(year.bars.length,12);
        check(year.bars[1],5000L);
        check(year.bars[2],5020L);
        check(year.total,10020L);
        check(year.categories.get("Food"),9000L);
        check(year.move(-1),LocalDate.of(2023,1,1));
        Entry manual = Entry.edit(null," 250.50 "," City Cafe ","",false);
        check(manual.paise,25050L);
        check(manual.name,"City Cafe");
        check(manual.category,"Food & dining");
        check(manual.manual,true);
        check(Entry.edit(null,"0.01","A","",false).paise,1L);
        for (String amount : new String[]{"","0","-1","1.234","1e2","10000000.01","1,25","."}) {
            try {
                Entry.edit(null,amount,"Shop","",false);
                throw new AssertionError("Accepted invalid amount");
            } catch (IllegalArgumentException expected) { count++; }
        }
        Entry sms = new Entry("stable","Cafe","Other","7:00 AM",25050,false,false,true);
        Entry skipped = Entry.edit(sms,"250.50","City Cafe","Food",true);
        check(skipped.id,sms.id);
        check(skipped.hasRef,true);
        check(skipped.manual,false);
        check(skipped.time,sms.time);
        Entry restored = Entry.edit(skipped,"100.01","Cafe","Breakfast",false);
        for (Periods.Mode mode : Periods.Mode.values()) {
            Periods report = new Periods(mode,march);
            skipped.includeIn(report,march);
            check(report.total,0L);
            check(report.count,0);
            check(report.entries.size(),mode == Periods.Mode.Daily ? 1 : 0);
            check(java.util.Arrays.stream(report.bars).sum(),0L);
            restored.includeIn(report,march);
            check(report.total,10001L);
            check(report.categories.get("Breakfast"),10001L);
            check(report.payees.get("Cafe"),10001L);
        }
        Periods daily = new Periods(Periods.Mode.Daily,march);
        manual.includeIn(daily,march.minusDays(1));
        check(daily.entries.size(),0);
        check(daily.bars[5],25050L);
        check(daily.total,0L);
        skipped.includeIn(daily,march);
        manual.includeIn(daily,march);
        check(daily.possibleMatch(manual),false);
        sms.includeIn(daily,march);
        check(daily.possibleMatch(manual),true);
        check(daily.possibleMatch(sms),true);
        check(daily.possibleMatch(skipped),false);
        System.out.println(count + " synthetic checks passed");
    }
}
