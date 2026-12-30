package app.sabaii;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * วิดเจ็ตหน้าจอหลัก "จดงาน + ใกล้ส่ง": ตัวละครสมุดบอกว่างานที่ใกล้ส่งที่สุดเหลืออีกกี่วัน (Card.java)
 * สูงพอ (4×3) = มี 4 กล่องจดงานชุดเดียวกับหน้าหลักของแอปใต้การ์ด · เตี้ยกว่า (4×2) = การ์ดเต็มใบ
 * แตะการ์ด = เปิดโน้ตของงานนั้น · แตะกล่อง = เปิดหน้าเพิ่มงานแบบนั้น (ไม่ต้องเชื่อมบัญชี)
 */
public class TasksWidget extends AppWidgetProvider {
    static final String ACTION_REFRESH = "app.sabaii.widget.REFRESH";

    /** สูงตั้งแต่นี้ (dp) = มีที่วางกล่องจดงานใต้การ์ด · กล่องสูง 80 + เว้น 8 */
    private static final int FULL = 236, QUICK = 88;
    /** ไม่มีงานค้างติดกันกี่วันถึงโผล่มาถาม */
    private static final int QUIET_DAYS = 3;

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        render(c, WidgetApi.cachedFeed(c));
        fetchAsync(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle options) {
        render(c, WidgetApi.cachedFeed(c)); // เปลี่ยนขนาด → จัดหัวใหม่
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String a = intent.getAction();
        if (ACTION_REFRESH.equals(a)) {
            render(c, WidgetApi.cachedFeed(c));
            fetchAsync(c);
        }
    }

    private void fetchAsync(Context c) {
        final PendingResult pr = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                if (WidgetApi.linked(app)) {
                    render(app, WidgetApi.feed(app));
                    QuickNote.refresh(app);
                } else {
                    render(app, null);
                }
            } catch (Exception e) {
                render(app, WidgetApi.cachedFeed(app)); // ไม่มีเน็ต = แสดงของเดิม · หลุดการเชื่อม = หน้าเชื่อม
            } finally {
                pr.finish();
            }
        }).start();
    }

    static void requestRefresh(Context c) {
        Intent i = new Intent(c, TasksWidget.class).setAction(ACTION_REFRESH);
        c.sendBroadcast(i);
    }

    static void render(Context c, JSONObject feed) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, TasksWidget.class));
        if (ids.length == 0) return;
        boolean linked = WidgetApi.linked(c);
        for (int id : ids) {
            android.os.Bundle o = m.getAppWidgetOptions(id);
            m.updateAppWidget(id, build(c, feed, linked, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)));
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
    static RemoteViews build(Context c, JSONObject feed, boolean linked, int w, int h) {
        if (w <= 0) w = 352;
        if (h <= 0) h = 292;
        boolean full = h >= FULL;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_card);
        v.setViewVisibility(R.id.w_quick, full ? View.VISIBLE : View.GONE);
        if (full) {
            v.setOnClickPendingIntent(R.id.q_text, Links.openPending(c, 100, "#/add/text"));
            v.setOnClickPendingIntent(R.id.q_voice, Links.openPending(c, 102, "#/add/voice"));
            v.setOnClickPendingIntent(R.id.q_camera, Links.openPending(c, 103, "#/add/camera"));
            v.setOnClickPendingIntent(R.id.q_attach, Links.openPending(c, 104, "#/add/photo"));
            v.setImageViewBitmap(R.id.q_camera_bg, Board.tile(c, (w - 24) / 4, 80, true));
        }
        int ch = full ? h - QUICK : h;
        PendingIntent home = Links.openPending(c, 105, "#/home");
        if (!linked) return card(c, v, Card.QUIET, w, ch, "มีการบ้านไหม", "แตะเพื่อเชื่อมบัญชี", Links.linkPending(c));
        if (feed == null) return card(c, v, Card.QUIET, w, ch, "แป๊บนะ", "กำลังโหลดงาน…", home);
        List<JSONObject> tasks = ordered(feed);
        if (tasks.isEmpty()) {
            long since = feed.optLong("empty_since", 0), days = since <= 0 ? 0 : (System.currentTimeMillis() - since) / 86400000L;
            return days >= QUIET_DAYS ? card(c, v, Card.QUIET, w, ch, "มีการบ้านไหม", "ว่างมา " + days + " วันแล้ว", Links.openPending(c, 106, "#/add/text"))
                : card(c, v, Card.DONE, w, ch, "สบายแล้ว", "ส่งครบทุกงาน", home);
        }
        JSONObject t = tasks.get(0);
        return card(c, v, Card.of(t), w, ch, Due.big(t), Due.str(t, "title"), Links.openPending(c, 300, "#/note/" + android.net.Uri.encode(Due.str(t, "id"))));
    }

    private static RemoteViews card(Context c, RemoteViews v, Card k, int w, int h, String big, String line, PendingIntent open) {
        float d = c.getResources().getDisplayMetrics().density, u = Card.unit(w, h);
        v.setImageViewBitmap(R.id.w_card, k.draw(c, w, h));
        v.setTextViewText(R.id.w_big, big);
        v.setTextViewTextSize(R.id.w_big, TypedValue.COMPLEX_UNIT_DIP, k.fit(c, big, w, h));
        v.setTextColor(R.id.w_big, k.ink);
        v.setTextViewText(R.id.w_title, line);
        v.setTextViewTextSize(R.id.w_title, TypedValue.COMPLEX_UNIT_DIP, Math.max(13, Math.min(18, 16.5f * u)));
        v.setTextColor(R.id.w_title, k.ink);
        v.setInt(R.id.w_title, "setMaxLines", h < 140 ? 1 : 2);
        v.setViewPadding(R.id.w_text, Math.round(Card.PAD * d), 0, Math.round((w - Card.PAD - k.room(w, h)) * d), 0); // ข้อความไม่ชนตัวละคร
        v.setContentDescription(R.id.w_next, big + " " + line);
        v.setOnClickPendingIntent(R.id.w_next, open);
        return v;
    }
}
