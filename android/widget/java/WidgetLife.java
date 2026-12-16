package app.sabaii;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.Application;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;

/**
 * 0.60.4 ให้วิดเจ็ตตามทันงานในแอป (เจ้าของ: "อยากให้มันขึ้นเลย")
 *  แอปจริงเป็นเว็บใน Chrome (TWA) → ฝั่ง native ไม่รู้ว่าเพิ่ม/แก้งานตอนไหน จึงดึงงานใหม่:
 *   · ทุกครั้งที่เปิดแอป และตอนกดย้อนกลับออกจากแอป (LauncherActivity กลับมาก่อนปิดตัว)
 *   · หลังเปิดแอป ตั้งปลุกเบา ๆ ไว้ 1 · 3 · 8 · 20 นาที (กดปุ่มโฮมออก วิดเจ็ตก็ตามทันใน ~1 นาที)
 *     ปลุกแบบไม่ตรงเวลาเป๊ะ (setWindow) ไม่ต้องขอสิทธิ์ · ไม่ปลุกเครื่องตอนจอดับ · ไม่มีวิดเจ็ต/ยังไม่เชื่อม = ไม่ทำอะไร
 *  ติดตั้งจาก Application.onCreate (widget/apply.mjs ใส่ WidgetLife.install(this) ให้)
 */
final class WidgetLife {
    private WidgetLife() {}

    private static final long[] AFTER_MIN = {1, 3, 8, 20};

    static void install(Application app) {
        app.registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityStarted(Activity a) {
                if (a.getClass().getName().equals("app.sabaii.LauncherActivity")) kick(a.getApplicationContext());
            }
            @Override public void onActivityCreated(Activity a, Bundle b) {}
            @Override public void onActivityResumed(Activity a) {}
            @Override public void onActivityPaused(Activity a) {}
            @Override public void onActivityStopped(Activity a) {}
            @Override public void onActivitySaveInstanceState(Activity a, Bundle b) {}
            @Override public void onActivityDestroyed(Activity a) {}
        });
    }

    /** ดึงงานตอนนี้ + ตั้งปลุกดึงซ้ำ (ตั้งใหม่ทับของเดิม ไม่ซ้อน) */
    static void kick(Context c) {
        if (!WidgetApi.linked(c)) return;
        Links.refreshAll(c);
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m.getAppWidgetIds(new ComponentName(c, TasksWidget.class)).length == 0) return;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long now = System.currentTimeMillis();
        for (int i = 0; i < AFTER_MIN.length; i++) {
            PendingIntent p = Links.broadcast(c, TasksWidget.class, TasksWidget.ACTION_REFRESH, 140 + i, null);
            am.cancel(p);
            am.setWindow(AlarmManager.RTC, now + AFTER_MIN[i] * 60_000L, 30_000L, p);
        }
    }
}
