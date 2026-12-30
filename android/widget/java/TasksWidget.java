package app.sabaii;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * วิดเจ็ตหน้าจอหลัก "ใกล้ส่ง" (4×2) · 0.99.105 งานถัดไปเป็นตัวเอก (แผงสีวิชา วันส่งตัวใหญ่) + อีก 2 งานข้าง ๆ
 * แตะวงกลม = ติ๊กว่าส่งแล้ว (ขึ้นบัญชีทันที) · แตะงาน = เปิดโน้ตของงานนั้นในแอป · ＋ = จดงาน
 */
public class TasksWidget extends AppWidgetProvider {
    static final String ACTION_DONE = "app.sabaii.widget.DONE";
    static final String ACTION_REFRESH = "app.sabaii.widget.REFRESH";

    private static final int[] ROW = {R.id.w_row1, R.id.w_row2};
    private static final int[] CHECK = {R.id.w_check1, R.id.w_check2};
    private static final int[] TITLE = {R.id.w_title1, R.id.w_title2};
    private static final int[] DUE = {R.id.w_due1, R.id.w_due2};
    private static final int NARROW = 250, LOW = 150; // dp
    private static final int NAVY = 0xFF0A2C75, BLUE = 0xFF1450D8, INK = 0xFF0B1B4D, SOFT = 0xFF5E6B85, RED = 0xFFC2362D;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        render(c, WidgetApi.cachedFeed(c), null, false);
        fetchAsync(c, null);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle options) {
        render(c, WidgetApi.cachedFeed(c), null, false); // เปลี่ยนขนาด → จัดหัวใหม่
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (ACTION_REFRESH.equals(a)) {
            render(c, WidgetApi.cachedFeed(c), null, true);
            fetchAsync(c, null);
        } else if (ACTION_DONE.equals(a)) {
            String id = intent.getStringExtra("id");
            if (id == null) return;
            render(c, WidgetApi.cachedFeed(c), id, true); // ขีดฆ่าทันที ไม่ต้องรอเน็ต
            fetchAsync(c, id);
        }
    }

    private void fetchAsync(Context c, String doneId) {
        final PendingResult pr = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                if (WidgetApi.linked(app)) {
                    if (doneId != null) WidgetApi.done(app, doneId);
                    render(app, WidgetApi.feed(app), null, false);
                    QuickNote.refresh(app);
                } else {
                    render(app, null, null, false);
                }
            } catch (Exception e) {
                render(app, WidgetApi.cachedFeed(app), null, false); // ไม่มีเน็ต = แสดงของเดิม · หลุดการเชื่อม = หน้าเชื่อม
            } finally {
                pr.finish();
            }
        }).start();
    }

    /** สีวิชา (จากแอป) · ไม่มี/อ่านไม่ได้ = กรมท่าของโลโก้ */
    static int subjectColor(JSONObject t) {
        try { return Color.parseColor(Due.str(t, "color")); } catch (Exception e) { return NAVY; }
    }

    static void requestRefresh(Context c) {
        Intent i = new Intent(c, TasksWidget.class).setAction(ACTION_REFRESH);
        c.sendBroadcast(i);
    }

    static void render(Context c, JSONObject feed, String doneId, boolean busy) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TasksWidget.class));
        if (ids.length == 0) return;
        boolean linked = WidgetApi.linked(c);
        for (int id : ids) {
            android.os.Bundle o = m.getAppWidgetOptions(id);
            int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            m.updateAppWidget(id, build(c, feed, doneId, busy, linked, w > 0 && w < NARROW, h > 0 && h < LOW));
        }
    }

    /** สีวิชาสว่าง (เหลือง เขียว ฟ้าอ่อน) = คงสีสด ใช้ตัวหนังสือกรมท่า · ที่เหลือ = ตัวหนังสือขาว ปรับให้เข้มพออ่านออก (4.5:1) */
    static boolean bright(int color) { return luminance(color) > .3; }

    static int panel(int color) {
        if (bright(color)) return color;
        float[] hsv = new float[3];
        Color.colorToHSV(color, hsv);
        while (hsv[2] > .1f && 1.05 / (luminance(Color.HSVToColor(hsv)) + .05) < 4.5) { hsv[2] -= .01f; hsv[1] = Math.min(1f, hsv[1] + .008f); }
        return Color.HSVToColor(hsv);
    }

    private static double luminance(int c) {
        double[] v = {Color.red(c) / 255.0, Color.green(c) / 255.0, Color.blue(c) / 255.0};
        for (int i = 0; i < 3; i++) v[i] = v[i] <= .03928 ? v[i] / 12.92 : Math.pow((v[i] + .055) / 1.055, 2.4);
        return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
    }

    /** ลำดับเดียวกับบอร์ดในแอป: วันนี้/พรุ่งนี้ → เลยกำหนด → ถัดไป → ไม่มีวันส่ง (งานค้างเก่าไม่แย่งที่งานที่ยังทัน) */
    static List<JSONObject> ordered(JSONObject feed) {
        JSONArray a = feed == null ? null : feed.optJSONArray("tasks");
        List<JSONObject> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) out.add(a.optJSONObject(i));
        Collections.sort(out, (x, y) -> rank(x) - rank(y)); // คงลำดับเดิมในกลุ่มเดียวกัน
        return out;
    }

    private static int rank(JSONObject t) {
        Integer d = Due.days(t);
        return d == null ? 3 : d < 0 ? 1 : d <= 1 ? 0 : 2;
    }

    private static void text(RemoteViews v, int id, String s) {
        v.setViewVisibility(id, s.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(id, s);
    }

    private static CharSequence struck(String s) {
        android.text.SpannableString t = new android.text.SpannableString(s);
        t.setSpan(new android.text.style.StrikethroughSpan(), 0, t.length(), 0);
        return t;
    }

    /** พื้นแผง + สีตัวหนังสือทั้งแผง */
    private static void paint(RemoteViews v, int color) {
        boolean ink = bright(color);
        int text = ink ? INK : Color.WHITE, quiet = ink ? 0xCC0B1B4D : 0xD9FFFFFF;
        v.setInt(R.id.w_hero_bg, "setColorFilter", panel(color));
        v.setTextColor(R.id.w_subject, quiet);
        v.setTextColor(R.id.w_title, text);
        v.setTextColor(R.id.w_day, text);
        v.setTextColor(R.id.w_time, quiet);
        v.setInt(R.id.w_check, "setColorFilter", text);
    }

    /** แผงเต็มวิดเจ็ตแบบไม่มีงาน: พาดหัว + บรรทัดบอกว่าแตะแล้วได้อะไร */
    private static RemoteViews solo(RemoteViews v, int color, String big, String line, PendingIntent open) {
        v.setViewVisibility(R.id.w_side, View.GONE);
        v.setViewVisibility(R.id.w_check, View.GONE);
        paint(v, color);
        text(v, R.id.w_subject, "SABAii");
        text(v, R.id.w_title, "");
        text(v, R.id.w_day, big);
        text(v, R.id.w_time, line);
        v.setOnClickPendingIntent(R.id.w_hero, open);
        return v;
    }

    /** หน้าตาวิดเจ็ต (แยกออกมาให้เทสต์วาดภาพได้โดยไม่ต้องมีหน้าจอโฮมจริง) · narrow = เหลือแค่งานถัดไป · low = ชื่องานบรรทัดเดียว */
    static RemoteViews build(Context c, JSONObject feed, String doneId, boolean busy, boolean linked, boolean narrow, boolean low) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tasks);
        for (int id : new int[]{R.id.w_title, TITLE[0], TITLE[1]}) v.setInt(id, "setMaxLines", low ? 1 : 2);
        if (!linked) return solo(v, BLUE, "เปิดวิดเจ็ต", "แตะเพื่อเห็นงานถัดไปตรงนี้", Links.linkPending(c));

        List<JSONObject> tasks = ordered(feed);
        if (feed == null) return solo(v, NAVY, "รอแป๊บ", "กำลังโหลดงาน…", Links.openPending(c, 103, "#/home"));
        if (tasks.isEmpty()) return solo(v, NAVY, "ส่งครบแล้ว", "แตะเพื่อจดงานใหม่", Links.openPending(c, 100, "#/add/text"));

        JSONObject t = tasks.get(0);
        String id = Due.str(t, "id"), title = Due.str(t, "title"), day = Due.label(t);
        boolean done = id.equals(doneId);
        v.setViewVisibility(R.id.w_check, View.VISIBLE);
        paint(v, subjectColor(t));
        v.setTextViewText(R.id.w_subject, subject(t)); // ว่างก็ยังจองบรรทัด ให้ชื่องานไม่ชนวงติ๊ก
        if (low) { // เตี้ย: ไม่มีที่ให้ชื่อวิชา → ชื่องานขึ้นไปอยู่ข้างวงติ๊กแทน
            v.setViewVisibility(R.id.w_subject, View.GONE);
            v.setViewPadding(R.id.w_title, 0, 0, Math.round(38 * c.getResources().getDisplayMetrics().density), 0);
        }
        v.setTextViewText(R.id.w_title, done ? struck(title) : title);
        text(v, R.id.w_day, done ? "ส่งแล้ว" : day.isEmpty() ? "ไม่รีบ" : day);
        String time = done || day.isEmpty() ? "" : Due.str(t, "due_time");
        text(v, R.id.w_time, time.isEmpty() || low ? "" : time + " น.");
        v.setImageViewResource(R.id.w_check, done ? R.drawable.widget_check_hero : R.drawable.widget_check);
        v.setContentDescription(R.id.w_check, "ติ๊กว่าส่งแล้ว: " + title);
        if (!done) v.setOnClickPendingIntent(R.id.w_check, Links.broadcast(c, TasksWidget.class, ACTION_DONE, 200, id));
        v.setOnClickPendingIntent(R.id.w_hero, Links.openPending(c, 300, note(id)));

        v.setViewVisibility(R.id.w_side, narrow ? View.GONE : View.VISIBLE);
        int rows = Math.min(low ? 1 : 2, tasks.size() - 1);
        for (int k = 0; k < ROW.length; k++) {
            boolean on = k < rows;
            v.setViewVisibility(ROW[k], on ? View.VISIBLE : low || rows == 0 ? View.GONE : View.INVISIBLE);
            if (on) row(c, v, k, tasks.get(k + 1), doneId);
        }
        v.setViewVisibility(R.id.w_prompt, rows == 0 ? View.VISIBLE : View.GONE); // มีงานเดียว = ที่ว่างชวนจดงานถัดไป
        v.setOnClickPendingIntent(R.id.w_prompt, Links.openPending(c, 100, "#/add/text"));
        int more = Math.max(0, feed.optInt("open", 0) - (doneId == null ? 0 : 1) - (done ? 0 : 1) - rows);
        v.setTextViewText(R.id.w_more, more > 0 ? "อีก " + more + " งาน" : "");
        v.setOnClickPendingIntent(R.id.w_head, Links.openPending(c, 101, "#/tasks"));
        v.setOnClickPendingIntent(R.id.w_add, Links.openPending(c, 100, "#/add/text"));
        return v;
    }

    /** "คณิตศาสตร์" · งานสอบที่ชื่อไม่ได้บอกว่าสอบ = "สอบ คณิตศาสตร์" */
    private static String subject(JSONObject t) {
        String s = Due.str(t, "subject");
        return "exam".equals(Due.str(t, "type")) && !Due.str(t, "title").contains("สอบ") ? ("สอบ " + s).trim() : s;
    }

    private static String note(String id) { return "#/note/" + android.net.Uri.encode(id); }

    private static void row(Context c, RemoteViews v, int k, JSONObject t, String doneId) {
        String id = Due.str(t, "id"), title = Due.str(t, "title"), time = Due.str(t, "due_time"), day = Due.label(t);
        boolean done = id.equals(doneId);
        v.setTextViewText(TITLE[k], done ? struck(title) : title);
        v.setTextColor(TITLE[k], done ? SOFT : INK);
        text(v, DUE[k], done ? "ส่งแล้ว" : day.isEmpty() || time.isEmpty() ? day : day + " " + time);
        v.setTextColor(DUE[k], !done && Due.urgent(t) ? RED : SOFT); // แดง = ถึงพรุ่งนี้ (กติกาเดียวกับในแอป)
        v.setImageViewResource(CHECK[k], done ? R.drawable.widget_check_done : R.drawable.widget_check);
        v.setInt(CHECK[k], "setColorFilter", done ? 0 : subjectColor(t)); // ตั้งทุกครั้ง: หน้าจอโฮมอาจใช้ view เดิมซ้ำ
        v.setContentDescription(CHECK[k], "ติ๊กว่าส่งแล้ว: " + title);
        if (!done) v.setOnClickPendingIntent(CHECK[k], Links.broadcast(c, TasksWidget.class, ACTION_DONE, 201 + k, id));
        v.setOnClickPendingIntent(ROW[k], Links.openPending(c, 301 + k, note(id)));
    }
}
