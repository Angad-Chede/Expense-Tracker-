package in.personalplanner.privateledger;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

final class Periods {
    enum Mode { Daily, Monthly, Yearly }
    final Mode mode;
    final LocalDate selected, first, end;
    final long[] bars;
    final List<Entry> entries = new ArrayList<>();
    final Map<String,Long> categories = new TreeMap<>();
    final Map<String,Long> payees = new TreeMap<>();
    long total;
    int count;
    private final Map<Long,Integer> origins = new HashMap<>();

    void addEntry(Entry row) {
        entries.add(row);
        if (!row.excluded) origins.merge(row.paise,row.manual ? 1 : 2,(a,b) -> a | b);
    }

    boolean possibleMatch(Entry row) {
        return !row.excluded && origins.getOrDefault(row.paise,0)==3;
    }

    Periods(Mode mode, LocalDate selected) {
        this.mode = mode;
        this.selected = selected;
        first = switch (mode) {
            case Daily -> selected.minusDays(6);
            case Monthly -> selected.withDayOfMonth(1);
            case Yearly -> selected.withDayOfYear(1);
        };
        end = switch (mode) {
            case Daily -> selected.plusDays(1);
            case Monthly -> first.plusMonths(1);
            case Yearly -> first.plusYears(1);
        };
        bars = new long[mode == Mode.Daily ? 7 : mode == Mode.Monthly ? first.lengthOfMonth() : 12];
    }

    LocalDate move(int amount) {
        return switch (mode) {
            case Daily -> selected.plusDays(amount);
            case Monthly -> first.plusMonths(amount);
            case Yearly -> first.plusYears(amount);
        };
    }

    String title() {
        String format = switch (mode) {
            case Daily -> "d MMM yyyy";
            case Monthly -> "MMMM yyyy";
            case Yearly -> "yyyy";
        };
        return selected.format(DateTimeFormatter.ofPattern(format, Locale.ENGLISH));
    }

    String label(int i) {
        if (mode == Mode.Monthly) return i == 0 || (i+1)%5 == 0 ? String.valueOf(i+1) : "";
        if (mode == Mode.Yearly) return first.plusMonths(i).getMonth().name().substring(0,1);
        return first.plusDays(i).format(DateTimeFormatter.ofPattern("EEE", Locale.ENGLISH));
    }

    void record(LocalDate day, long paise, String category, String name) {
        if (day.isBefore(first) || !day.isBefore(end)) return;
        int i = mode == Mode.Yearly ? day.getMonthValue()-1 : (int)(day.toEpochDay()-first.toEpochDay());
        bars[i] += paise;
        if (mode == Mode.Daily && !selected.equals(day)) return;
        total += paise;
        count++;
        categories.merge(category,paise,Long::sum);
        payees.merge(name,paise,Long::sum);
    }
}
