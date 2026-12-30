package app.sabaii;

import org.json.JSONObject;

import java.util.Calendar;

/** ป้ายกำหนดส่ง: เลยกำหนด · วันนี้ · พรุ่งนี้ · วันเสาร์ (ภายใน 6 วัน) · 3 ธ.ค. */
final class Due {
    static final String[] DOW = {"วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัส", "วันศุกร์", "วันเสาร์"};
    static final String[] MON = {"ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."};

    private Due() {}

    /** จำนวนวันจากวันนี้ถึงกำหนดส่ง · ไม่มีกำหนด/อ่านไม่ได้ = null */
    static Integer days(JSONObject t) {
        String d = t.optString("due_date", "");
        if (d.length() < 10 || "null".equals(d)) return null;
        try {
            Calendar due = Calendar.getInstance();
            due.clear();
            due.set(Integer.parseInt(d.substring(0, 4)), Integer.parseInt(d.substring(5, 7)) - 1, Integer.parseInt(d.substring(8, 10)));
            Calendar now = Calendar.getInstance();
            Calendar today = Calendar.getInstance();
            today.clear();
            today.set(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH));
            return (int) Math.round((due.getTimeInMillis() - today.getTimeInMillis()) / 86400000.0);
        } catch (Exception e) {
            return null;
        }
    }

    static String label(JSONObject t) {
        Integer n = days(t);
        if (n == null) return "";
        if (n < 0) return "เลยกำหนด";
        if (n == 0) return "วันนี้";
        if (n == 1) return "พรุ่งนี้";
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_MONTH, n);
        if (n < 7) return DOW[c.get(Calendar.DAY_OF_WEEK) - 1];
        return c.get(Calendar.DAY_OF_MONTH) + " " + MON[c.get(Calendar.MONTH)];
    }

    /** บรรทัดใหญ่บนการ์ดตัวละคร */
    static String big(JSONObject t) {
        Integer n = days(t);
        String time = str(t, "due_time");
        if (n == null) return "ไม่รีบ";
        if (n < 0) return "เลยมา " + -n + " วัน";
        if (n == 0) return time.isEmpty() ? "ส่งวันนี้" : "วันนี้ " + time;
        if (n == 1) return time.isEmpty() ? "พรุ่งนี้นะ" : "พรุ่งนี้ " + time;
        return "อีก " + n + " วัน";
    }

    /** ด่วน (แดง) = เลยกำหนด วันนี้ พรุ่งนี้ */
    static boolean urgent(JSONObject t) {
        Integer n = days(t);
        return n != null && n <= 1;
    }

    static String str(JSONObject t, String k) {
        return t.isNull(k) ? "" : t.optString(k, "");
    }
}
