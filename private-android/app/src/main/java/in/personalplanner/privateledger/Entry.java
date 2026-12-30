package in.personalplanner.privateledger;

import java.math.BigDecimal;
import java.time.LocalDate;

final class Entry {
    final String id, name, category, time;
    final long paise;
    final boolean manual, excluded, hasRef;

    Entry(String id, String name, String category, String time, long paise,
          boolean manual, boolean excluded, boolean hasRef) {
        this.id = id;
        this.name = name;
        this.category = category;
        this.time = time;
        this.paise = paise;
        this.manual = manual;
        this.excluded = excluded;
        this.hasRef = hasRef;
    }

    static Entry edit(Entry old, String amount, String name, String category, boolean excluded) {
        amount = amount.trim();
        name = name.trim();
        category = category.trim();
        if (!amount.matches("[0-9]{1,8}(\\.[0-9]{1,2})?"))
            throw new IllegalArgumentException("Enter rupees with up to two decimal places.");
        long value = new BigDecimal(amount).movePointRight(2).longValueExact();
        if (value < 1 || value > 1000000000L)
            throw new IllegalArgumentException("Enter ₹0.01 to ₹1,00,00,000.");
        if (name.isEmpty() || name.length() > 64 || category.length() > 40)
            throw new IllegalArgumentException("Enter a payee (1–64 characters) and a category up to 40 characters.");
        if (category.isEmpty()) category = Debit.category(name);
        if (old == null) return new Entry(null,name,category,"",value,true,false,false);
        return new Entry(old.id,name,category,old.time,value,old.manual,excluded,old.hasRef);
    }

    void includeIn(Periods stats, LocalDate date) {
        if (stats.mode == Periods.Mode.Daily && date.equals(stats.selected)) stats.addEntry(this);
        if (!excluded) stats.record(date,paise,category,name);
    }
}
