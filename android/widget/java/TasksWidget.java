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
    private static final int[] DOT = {R.id.w_dot1, R.id.w_dot2, R.id.w_dot3};
    private static final int[] SUBROW = {R.id.w_subrow1, R.id.w_subrow2, R.id.w_subrow3};
    private static final int BLUE = 0xFF0062FF;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        render(c, WidgetApi.cachedFeed(c), null, false);
        fetchAsync(c, null);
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
        m.updateAppWidget(ids, build(c, feed, doneId, busy, WidgetApi.linked(c)));
    }

    /** หน้าตาวิดเจ็ต (แยกออกมาให้เทสต์วาดภาพได้โดยไม่ต้องมีหน้าจอโฮมจริง) */
    static RemoteViews build(Context c, JSONObject feed, String doneId, boolean busy, boolean linked) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tasks);

        v.setOnClickPendingIntent(R.id.w_add, Links.openPending(c, 100, "#/add/text"));
        v.setOnClickPendingIntent(R.id.w_head, Links.openPending(c, 101, "#/tasks"));
        v.setOnClickPendingIntent(R.id.w_refresh, Links.broadcast(c, TasksWidget.class, ACTION_REFRESH, 102, null));
        v.setInt(R.id.w_refresh, "setImageAlpha", busy ? 80 : 255); // กำลังโหลด = จางลง

        if (!linked) {
            for (int r : ROW) v.setViewVisibility(r, View.GONE);
            v.setViewVisibility(R.id.w_chip, View.GONE);
            v.setViewVisibility(R.id.w_empty, View.VISIBLE);
            v.setViewVisibility(R.id.w_empty_art, View.VISIBLE);
            v.setTextViewText(R.id.w_empty_title, "เห็นงานที่ใกล้ส่งตรงนี้");
            v.setTextViewText(R.id.w_empty_sub, "แตะเพื่อเชื่อมบัญชี SABAii");
            v.setOnClickPendingIntent(R.id.w_empty, Links.linkPending(c));
            return v;
        }

        JSONArray tasks = feed == null ? new JSONArray() : feed.optJSONArray("tasks");
        if (tasks == null) tasks = new JSONArray();
        int tomorrow = 0, open = feed == null ? 0 : feed.optInt("open", 0);
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            Integer d = t == null ? null : Due.days(t);
            if (d != null && d <= 1) tomorrow++;
        }
        if (doneId != null) open = Math.max(0, open - 1);
        v.setViewVisibility(R.id.w_chip, open > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.w_chip, tomorrow > 0 ? "ด่วน " + tomorrow + " งาน" : "ค้าง " + open + " งาน");
        // 0.60.4 แดงเฉพาะงานด่วน (ถึงพรุ่งนี้) · ไม่ด่วน = ฟ้าเรียบ ๆ ไม่ให้ตกใจ
        v.setTextColor(R.id.w_chip, Color.parseColor(tomorrow > 0 ? "#C2362D" : "#2B4A9A"));
        v.setInt(R.id.w_chip, "setBackgroundResource", tomorrow > 0 ? R.drawable.widget_chip : R.drawable.widget_pill);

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
            String subj = Due.str(t, "subject");
            String time = Due.str(t, "due_time");
            // 0.60.4 ไม่มีวิชา/เวลา = ไม่ต้องมีบรรทัดรอง (เดิมเขียน "ไม่มีวิชา" ดูรก)
            String sub = done ? "ส่งแล้ว" : subj.isEmpty() ? (time.isEmpty() ? "" : "ส่ง " + time) : subj + (time.isEmpty() ? "" : " · " + time);
            v.setViewVisibility(SUBROW[k], sub.isEmpty() ? View.GONE : View.VISIBLE);
            v.setViewVisibility(DOT[k], subj.isEmpty() && !done ? View.GONE : View.VISIBLE);
            v.setTextViewText(SUB[k], sub);
            String due = done ? "" : Due.label(t);
            Integer days = Due.days(t);
            boolean now = days != null && days <= 0, hot = Due.urgent(t);
            v.setViewVisibility(DUE[k], due.isEmpty() ? View.GONE : View.VISIBLE);
            v.setTextViewText(DUE[k], due);
            v.setTextColor(DUE[k], now ? Color.WHITE : Color.parseColor(hot ? "#C21F35" : "#2B4A9A"));
            v.setInt(DUE[k], "setBackgroundResource", now ? R.drawable.widget_pill_now : hot ? R.drawable.widget_pill_hot : R.drawable.widget_pill);
            // สีวิชาเดียวกับในแอป: วงกลมติ๊ก + จุดหน้าชื่อวิชา
            int color = subjectColor(t);
            v.setInt(DOT[k], "setColorFilter", subj.isEmpty() ? 0xFFB7C0D3 : color);
            v.setInt(CHECK[k], "setColorFilter", done ? 0 : color); // ตั้งทุกครั้ง: หน้าจอโฮมอาจใช้ view เดิมซ้ำ
            v.setTextColor(TITLE[k], Color.parseColor(done ? "#7A859E" : "#0B1B4D"));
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
            v.setInt(CHECK[k], "setColorFilter", BLUE);
            v.setContentDescription(CHECK[k], "จดงานใหม่");
            v.setTextViewText(TITLE[k], "จดงานใหม่");
            v.setTextColor(TITLE[k], BLUE);
            v.setViewVisibility(SUBROW[k], View.GONE);
            v.setViewVisibility(DUE[k], View.GONE);
            PendingIntent add = Links.openPending(c, 310 + k, "#/add/text");
            v.setOnClickPendingIntent(CHECK[k], add);
            v.setOnClickPendingIntent(ROW[k], add);
        }
        boolean empty = shown == 0;
        v.setViewVisibility(R.id.w_empty, empty ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_empty_art, View.GONE);
        v.setTextViewText(R.id.w_empty_title, feed == null ? "กำลังโหลดงาน…" : "ไม่มีงานค้าง เก่งมาก");
        v.setTextViewText(R.id.w_empty_sub, feed == null ? "" : "แตะ + เพื่อจดงานใหม่");
        v.setOnClickPendingIntent(R.id.w_empty, Links.openPending(c, 103, "#/home"));
        return v;
    }
}
