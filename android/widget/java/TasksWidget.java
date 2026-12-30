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
 * วิดเจ็ตหน้าจอหลัก 4×2 "จดงาน + ใกล้ส่ง": 4 กล่องจดงานชุดเดียวกับหน้าหลักของแอป + งานที่ใกล้ส่งที่สุด
 * แตะกล่อง = เปิดหน้าเพิ่มงานแบบนั้น (ไม่ต้องเชื่อมบัญชี) · แตะวงกลม = ติ๊กว่าส่งแล้ว (ขึ้นบัญชีทันที) · แตะงาน = เปิดโน้ตของงานนั้น
 */
public class TasksWidget extends AppWidgetProvider {
    static final String ACTION_DONE = "app.sabaii.widget.DONE";
    static final String ACTION_REFRESH = "app.sabaii.widget.REFRESH";

    private static final int BLUE = 0xFF0A6CF1, INK = 0xFF0B1B4D, SOFT = 0xFF5E6B85, RED = 0xFFC2362D;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        render(c, WidgetApi.cachedFeed(c), null);
        fetchAsync(c, null);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle options) {
        render(c, WidgetApi.cachedFeed(c), null); // เปลี่ยนขนาด → จัดหัวใหม่
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (ACTION_REFRESH.equals(a)) {
            render(c, WidgetApi.cachedFeed(c), null);
            fetchAsync(c, null);
        } else if (ACTION_DONE.equals(a)) {
            String id = intent.getStringExtra("id");
            if (id == null) return;
            render(c, WidgetApi.cachedFeed(c), id); // ขีดฆ่าทันที ไม่ต้องรอเน็ต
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
                    render(app, WidgetApi.feed(app), null);
                    QuickNote.refresh(app);
                } else {
                    render(app, null, null);
                }
            } catch (Exception e) {
                render(app, WidgetApi.cachedFeed(app), null); // ไม่มีเน็ต = แสดงของเดิม · หลุดการเชื่อม = หน้าเชื่อม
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

    static void render(Context c, JSONObject feed, String doneId) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TasksWidget.class));
        if (ids.length == 0) return;
        boolean linked = WidgetApi.linked(c);
        for (int id : ids) {
            android.os.Bundle o = m.getAppWidgetOptions(id);
            m.updateAppWidget(id, build(c, feed, doneId, linked, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)));
        }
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

    /** หน้าตาวิดเจ็ต (แยกออกมาให้เทสต์วาดภาพได้โดยไม่ต้องมีหน้าจอโฮมจริง) · w h = ขนาดวิดเจ็ตเป็น dp (0 = ยังไม่รู้) */
    static RemoteViews build(Context c, JSONObject feed, String doneId, boolean linked, int w, int h) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tasks);
        if (w <= 0) w = 352;
        if (h <= 0) h = 196;
        boolean low = h < 180;
        v.setOnClickPendingIntent(R.id.q_text, Links.openPending(c, 100, "#/add/text"));
        v.setOnClickPendingIntent(R.id.q_voice, Links.openPending(c, 102, "#/add/voice"));
        v.setOnClickPendingIntent(R.id.q_camera, Links.openPending(c, 103, "#/add/camera"));
        v.setOnClickPendingIntent(R.id.q_attach, Links.openPending(c, 104, "#/add/photo"));
        v.setImageViewBitmap(R.id.q_camera_bg, Board.tile(c, ((w - 8) / 2 - 8) / 2, (h - 8) * 10 / 21, !low));
        if (low) { // เตี้ย: เหลือภาพ ไม่มีชื่อกล่อง (โปรแกรมอ่านจอยังอ่านชื่อ)
            for (int id : new int[]{R.id.w_name_type, R.id.w_name_speak, R.id.w_name_shoot, R.id.w_name_attach}) v.setViewVisibility(id, View.GONE);
            v.setInt(R.id.w_title, "setMaxLines", 1);
        }

        if (!linked) return message(v, "ดูงานใกล้ส่ง", "แตะเพื่อเชื่อมบัญชี", BLUE, Links.linkPending(c));
        if (feed == null) return message(v, "กำลังโหลดงาน…", "", SOFT, Links.openPending(c, 105, "#/home"));
        List<JSONObject> tasks = ordered(feed);
        if (tasks.isEmpty()) return message(v, "ส่งครบทุกงานแล้ว", "วันนี้สบายใจได้", SOFT, Links.openPending(c, 105, "#/home"));

        JSONObject t = tasks.get(0);
        String id = Due.str(t, "id"), title = Due.str(t, "title"), time = Due.str(t, "due_time"), day = Due.label(t);
        Integer n = Due.days(t);
        boolean done = id.equals(doneId), late = n != null && n < 0;
        v.setTextViewText(R.id.w_title, done ? struck(title) : title);
        v.setTextColor(R.id.w_title, done ? SOFT : INK);
        v.setTextViewText(R.id.w_due, done ? "ส่งแล้ว" : day.isEmpty() || time.isEmpty() || late ? day : day + " " + time);
        v.setTextColor(R.id.w_due, !done && Due.urgent(t) ? RED : SOFT); // แดง = ถึงพรุ่งนี้ (กติกาเดียวกับในแอป)
        int more = feed.optInt("open", 0) - 1;
        v.setTextViewText(R.id.w_more, more > 0 ? "อีก " + more + " งาน" : "");
        v.setOnClickPendingIntent(R.id.w_more, Links.openPending(c, 101, "#/tasks"));
        v.setViewVisibility(R.id.w_check, View.VISIBLE);
        v.setImageViewResource(R.id.w_check, done ? R.drawable.widget_check_done : R.drawable.widget_check);
        v.setInt(R.id.w_check, "setColorFilter", done ? 0 : subjectColor(t)); // ตั้งทุกครั้ง: หน้าจอโฮมอาจใช้ view เดิมซ้ำ
        v.setContentDescription(R.id.w_check, "ติ๊กว่าส่งแล้ว: " + title);
        if (!done) v.setOnClickPendingIntent(R.id.w_check, Links.broadcast(c, TasksWidget.class, ACTION_DONE, 200, id));
        v.setOnClickPendingIntent(R.id.w_next, Links.openPending(c, 300, "#/note/" + android.net.Uri.encode(id)));
        return v;
    }

    /** กล่องงานตอนไม่มีงานให้โชว์ (4 กล่องจดงานยังใช้ได้ตามปกติ) */
    private static RemoteViews message(RemoteViews v, String title, String line, int color, PendingIntent open) {
        v.setViewVisibility(R.id.w_check, View.GONE);
        v.setTextViewText(R.id.w_title, title);
        v.setTextColor(R.id.w_title, INK);
        v.setTextViewText(R.id.w_due, line);
        v.setTextColor(R.id.w_due, color);
        v.setTextViewText(R.id.w_more, "");
        v.setOnClickPendingIntent(R.id.w_next, open);
        return v;
    }

    private static CharSequence struck(String s) {
        android.text.SpannableString t = new android.text.SpannableString(s);
        t.setSpan(new android.text.style.StrikethroughSpan(), 0, t.length(), 0);
        return t;
    }
}
