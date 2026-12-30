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

/**
 * วิดเจ็ตหน้าจอหลัก "ใกล้ส่ง" (4×2): งานที่ยังไม่เสร็จ 3 ชิ้นแรกเรียงกำหนดส่ง
 * แตะวงกลม = ติ๊กว่าส่งแล้ว (ขึ้นบัญชีทันที) · แตะชื่องาน = เปิดโน้ตของงานนั้นในแอป · ＋ = จดงาน
 */
public class TasksWidget extends AppWidgetProvider {
    static final String ACTION_DONE = "app.sabaii.widget.DONE";
    static final String ACTION_REFRESH = "app.sabaii.widget.REFRESH";

    private static final int[] ROW = {R.id.w_row1, R.id.w_row2, R.id.w_row3};
    private static final int[] CHECK = {R.id.w_check1, R.id.w_check2, R.id.w_check3};
    private static final int[] TITLE = {R.id.w_title1, R.id.w_title2, R.id.w_title3};
    private static final int[] SUB = {R.id.w_sub1, R.id.w_sub2, R.id.w_sub3};
    private static final int[] DUE = {R.id.w_due1, R.id.w_due2, R.id.w_due3};
    private static final int[] TIME = {R.id.w_time1, R.id.w_time2, R.id.w_time3};
    private static final int NARROW = 250; // dp
    private static final int BLUE = 0xFF0062FF, INK = 0xFF0B1B4D, SOFT = 0xFF5E6B85, RED = 0xFFC2362D;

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

    /** สีวิชา (จากแอป) · ไม่มี/อ่านไม่ได้ = ฟ้าแบรนด์ */
    static int subjectColor(JSONObject t) {
        try { return Color.parseColor(Due.str(t, "color")); } catch (Exception e) { return BLUE; }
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
            int w = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            m.updateAppWidget(id, build(c, feed, doneId, busy, linked, w > 0 && w < NARROW));
        }
    }

    /** หัววิดเจ็ต = ประโยคที่ตอบว่าต้องทำอะไรก่อน (แทน "ใกล้ส่ง" + ป้ายแดง) · ใช้ได้ทั้งงานและสอบ จึงไม่มีคำว่า "ส่ง" */
    static String headline(JSONArray tasks, int open, String doneId) {
        int late = 0, today = 0, tomorrow = 0;
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            Integer d = t == null || Due.str(t, "id").equals(doneId) ? null : Due.days(t);
            if (d == null) continue;
            if (d < 0) late++; else if (d == 0) today++; else if (d == 1) tomorrow++;
        }
        if (doneId != null) open--;
        return today > 0 ? "วันนี้ " + today + " งาน" : tomorrow > 0 ? "พรุ่งนี้ " + tomorrow + " งาน"
            : late > 0 ? "เลยกำหนด " + late + " งาน" : open > 0 ? "ค้าง " + open + " งาน" : "ใกล้ส่ง";
    }

    private static void text(RemoteViews v, int id, String s) {
        v.setViewVisibility(id, s.isEmpty() ? View.GONE : View.VISIBLE);
        v.setTextViewText(id, s);
    }

    /** หน้าตาวิดเจ็ต (แยกออกมาให้เทสต์วาดภาพได้โดยไม่ต้องมีหน้าจอโฮมจริง) */
    static RemoteViews build(Context c, JSONObject feed, String doneId, boolean busy, boolean linked, boolean narrow) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tasks);
        // ย่อแคบ: เอาโลโก้กับปุ่มโหลดออก ให้หัวอ่านได้ครบ (งานยังโหลดเองทุก 30 นาทีและทุกครั้งที่เปิดแอป)
        v.setViewVisibility(R.id.w_logo, narrow ? View.GONE : View.VISIBLE);
        v.setViewPadding(R.id.w_head, narrow ? Math.round(12 * c.getResources().getDisplayMetrics().density) : 0, 0, 0, 0);

        v.setOnClickPendingIntent(R.id.w_add, Links.openPending(c, 100, "#/add/text"));
        v.setOnClickPendingIntent(R.id.w_head, Links.openPending(c, 101, "#/tasks"));
        v.setOnClickPendingIntent(R.id.w_refresh, Links.broadcast(c, TasksWidget.class, ACTION_REFRESH, 102, null));
        v.setInt(R.id.w_refresh, "setImageAlpha", busy ? 80 : 255); // กำลังโหลด = จางลง

        if (!linked) {
            for (int r : ROW) v.setViewVisibility(r, View.GONE);
            v.setTextViewText(R.id.w_head_text, "ใกล้ส่ง");
            v.setViewVisibility(R.id.w_refresh, View.GONE); // ยังไม่เชื่อม = ไม่มีอะไรให้โหลด
            v.setViewVisibility(R.id.w_empty, View.VISIBLE);
            v.setTextViewText(R.id.w_empty_title, "เห็นงานที่ใกล้ส่งตรงนี้");
            v.setTextViewText(R.id.w_empty_sub, "แตะเพื่อเชื่อมบัญชี SABAii");
            v.setTextColor(R.id.w_empty_sub, BLUE);
            v.setOnClickPendingIntent(R.id.w_empty, Links.linkPending(c));
            return v;
        }

        JSONArray tasks = feed == null ? new JSONArray() : feed.optJSONArray("tasks");
        if (tasks == null) tasks = new JSONArray();
        v.setViewVisibility(R.id.w_refresh, narrow ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.w_head_text, headline(tasks, feed == null ? 0 : feed.optInt("open", 0), doneId));

        int shown = 0;
        for (int i = 0; i < tasks.length() && shown < ROW.length; i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t == null) continue;
            String id = Due.str(t, "id");
            boolean done = id.equals(doneId);
            int k = shown++;
            v.setViewVisibility(ROW[k], View.VISIBLE);
            android.text.SpannableString title = new android.text.SpannableString(Due.str(t, "title"));
            if (done) title.setSpan(new android.text.style.StrikethroughSpan(), 0, title.length(), 0);
            v.setTextViewText(TITLE[k], title);
            // วิชาอยู่ใต้ชื่องาน · เวลาอยู่ใต้วันส่ง · ไม่มี = ไม่ต้องมีบรรทัดนั้น
            text(v, SUB[k], done ? "ส่งแล้ว" : Due.str(t, "subject"));
            String due = done ? "" : Due.label(t);
            text(v, DUE[k], due);
            text(v, TIME[k], due.isEmpty() ? "" : Due.str(t, "due_time"));
            v.setTextColor(DUE[k], Due.urgent(t) ? RED : INK); // แดง = ถึงพรุ่งนี้ (กติกาเดียวกับในแอป)
            // สีวิชาเดียวกับในแอป อยู่ที่วงกลมติ๊กที่เดียว
            int color = subjectColor(t);
            v.setInt(CHECK[k], "setColorFilter", done ? 0 : color); // ตั้งทุกครั้ง: หน้าจอโฮมอาจใช้ view เดิมซ้ำ
            v.setTextColor(TITLE[k], done ? SOFT : INK);
            v.setImageViewResource(CHECK[k], done ? R.drawable.widget_check_done : R.drawable.widget_check);
            v.setContentDescription(CHECK[k], "ติ๊กว่าส่งแล้ว: " + Due.str(t, "title"));
            if (!done) v.setOnClickPendingIntent(CHECK[k], Links.broadcast(c, TasksWidget.class, ACTION_DONE, 200 + k, id));
            v.setOnClickPendingIntent(ROW[k], Links.openPending(c, 300 + k, "#/note/" + android.net.Uri.encode(id)));
        }
        // 0.60.4 งานน้อยกว่า 3: งานชิดบน · แถวถัดไป = "จดงานใหม่" · ที่เหลือเว้นว่าง (เดิมงานเดียวลอยกลางวิดเจ็ต)
        for (int k = shown; k < ROW.length; k++) {
            boolean slot = shown > 0 && k == shown;
            v.setViewVisibility(ROW[k], shown == 0 ? View.GONE : slot ? View.VISIBLE : View.INVISIBLE);
            if (!slot) continue;
            v.setImageViewResource(CHECK[k], R.drawable.widget_ic_plus);
            v.setInt(CHECK[k], "setColorFilter", SOFT);
            v.setContentDescription(CHECK[k], "จดงานใหม่");
            v.setTextViewText(TITLE[k], "จดงานใหม่");
            v.setTextColor(TITLE[k], SOFT);
            text(v, SUB[k], "");
            text(v, DUE[k], "");
            text(v, TIME[k], "");
            PendingIntent add = Links.openPending(c, 310 + k, "#/add/text");
            v.setOnClickPendingIntent(CHECK[k], add);
            v.setOnClickPendingIntent(ROW[k], add);
        }
        boolean empty = shown == 0;
        v.setViewVisibility(R.id.w_empty, empty ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.w_empty_title, feed == null ? "กำลังโหลดงาน…" : "ไม่มีงานค้าง เก่งมาก");
        v.setTextViewText(R.id.w_empty_sub, feed == null ? "" : "แตะ + เพื่อจดงานใหม่");
        v.setTextColor(R.id.w_empty_sub, SOFT);
        v.setOnClickPendingIntent(R.id.w_empty, Links.openPending(c, 103, "#/home"));
        return v;
    }
}
