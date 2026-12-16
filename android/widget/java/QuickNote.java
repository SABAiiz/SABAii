package app.sabaii;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * แถบ "จดงาน" บนจอล็อก (แจ้งเตือนแบบปักไว้ เงียบ ไม่สั่น)
 *   บรรทัดบน = งานด่วน ("พรุ่งนี้ส่ง 2 งาน · ใบงานคณิต 3")
 *   ปุ่ม "พิมพ์งาน" = พิมพ์ในแถบได้เลยโดยไม่ต้องปลดล็อก (เหมือนช่องพิมพ์หน้าแรก: "คณิต ใบงาน 7 ส่งพรุ่งนี้")
 *     → widget_add ขึ้นบัญชี · แอปแกะวิชา/วันส่งตอนเปิดครั้งถัดไป
 *   ปุ่ม "ถ่ายกระดาน" / "พูด" = ปลดล็อกแล้วเปิดหน้าเพิ่มงานนั้นในแอป
 * แสดงเฉพาะเมื่อเชื่อมวิดเจ็ตแล้ว · ปิดได้ที่ กดค้างแถบ › ปิดการแจ้งเตือน "จดงาน"
 */
public class QuickNote extends BroadcastReceiver {
    static final String CHANNEL = "sabaii_quick";
    static final int ID = 4401;
    static final String ACTION_ADD = "app.sabaii.quick.ADD";
    static final String INPUT = "text";

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        final Context app = c.getApplicationContext();
        if (ACTION_ADD.equals(a)) {
            Bundle in = RemoteInput.getResultsFromIntent(intent);
            CharSequence cs = in == null ? null : in.getCharSequence(INPUT);
            final String text = cs == null ? "" : cs.toString().trim();
            if (text.isEmpty()) { refresh(app); return; }
            final PendingResult pr = goAsync();
            new Thread(() -> {
                String msg;
                try {
                    WidgetApi.add(app, text);
                    msg = "✓ จดแล้ว: " + text;
                    try { WidgetApi.feed(app); } catch (Exception ignored) { }
                    TasksWidget.requestRefresh(app);
                } catch (WidgetApi.Unlinked e) {
                    msg = "วิดเจ็ตหลุดจากบัญชี เปิดแอปเพื่อเชื่อมใหม่";
                } catch (Exception e) {
                    msg = "ยังไม่ได้จด (ไม่มีเน็ต?) ลองอีกครั้ง: " + text;
                }
                post(app, msg);
                pr.finish();
            }).start();
        } else {
            // เปิดเครื่องใหม่ / อัปเดตแอป → ปักแถบกลับมา
            refresh(app);
        }
    }

    /** วาดแถบใหม่จากงานล่าสุดที่เก็บไว้ (ไม่ได้เชื่อม = เอาแถบออก) */
    static void refresh(Context c) {
        post(c, null);
    }

    private static void post(Context c, String flash) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (!WidgetApi.linked(c)) { nm.cancel(ID); return; }
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "จดงาน (จอล็อก)", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("แถบจดงานเร็วบนจอล็อก และงานที่ใกล้ส่ง");
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }

        String[] summary = summary(WidgetApi.cachedFeed(c));
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.widget_ic_note)
                .setColor(0xFF0A6CF1)
                .setContentTitle(flash != null ? flash : summary[0])
                .setContentText(summary[1])
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(Links.openPending(c, 120, "#/tasks"));
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);

        RemoteInput input = new RemoteInput.Builder(INPUT)
                .setLabel("เช่น คณิต ใบงาน 7 ส่งพรุ่งนี้")
                .build();
        Intent addI = new Intent(c, QuickNote.class).setAction(ACTION_ADD);
        PendingIntent addP = PendingIntent.getBroadcast(c, 121, addI, PendingIntent.FLAG_UPDATE_CURRENT | Links.mutable());
        Notification.Action.Builder type = new Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(c, R.drawable.widget_ic_pencil), "พิมพ์งาน", addP)
                .addRemoteInput(input);
        type.setAllowGeneratedReplies(false);
        b.addAction(type.build());
        b.addAction(new Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(c, R.drawable.widget_ic_camera), "ถ่ายกระดาน",
                Links.openPending(c, 122, "#/add/camera")).build());
        b.addAction(new Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(c, R.drawable.widget_ic_mic), "พูดงาน",
                Links.openPending(c, 123, "#/add/voice")).build());
        try {
            nm.notify(ID, b.build());
        } catch (SecurityException ignored) {
            // Android 13+: ยังไม่ได้อนุญาตการแจ้งเตือน (LinkActivity ขอให้ตอนเชื่อม)
        }
    }

    /** {หัว, บรรทัดรอง} จากงานที่เก็บไว้ */
    static String[] summary(JSONObject feed) {
        JSONArray tasks = feed == null ? null : feed.optJSONArray("tasks");
        if (tasks == null || tasks.length() == 0) return new String[]{"ไม่มีงานค้าง · จดงานใหม่ได้เลย", "แตะ \"พิมพ์งาน\" แล้วพิมพ์ได้ทันที"};
        int urgent = 0;
        String first = "";
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject t = tasks.optJSONObject(i);
            if (t == null) continue;
            if (first.isEmpty()) first = Due.str(t, "title") + (Due.label(t).isEmpty() ? "" : " · " + Due.label(t));
            if (Due.urgent(t)) urgent++;
        }
        String head = urgent > 0 ? "ด่วน " + urgent + " งาน (ถึงพรุ่งนี้)" : "ค้าง " + feed.optInt("open", tasks.length()) + " งาน";
        return new String[]{head, first};
    }
}
