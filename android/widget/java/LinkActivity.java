package app.sabaii;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.widget.Toast;

import java.security.SecureRandom;

/**
 * เชื่อมวิดเจ็ตกับบัญชี (หน้าจอโปร่งใส ไม่มีหน้าตา)
 *  1) ACTION_START (แตะวิดเจ็ตที่ยังไม่เชื่อม): สุ่มรหัสครั้งเดียว n เก็บไว้ 10 นาที → เปิดแอปที่ #/widget-link?n=…
 *  2) เว็บได้กุญแจจาก widget_link() → เปิด sabaii-widget://link?n=…&k=… กลับมาที่นี่
 *     รับเฉพาะ n ที่ตรงกับที่เพิ่งสุ่ม (เว็บอื่นยิงลิงก์นี้มาเชื่อมวิดเจ็ตกับบัญชีของคนอื่นไม่ได้)
 */
public class LinkActivity extends Activity {
    static final String ACTION_START = "app.sabaii.widget.LINK";
    private static final long TTL = 10 * 60 * 1000L;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Intent i = getIntent();
        if (ACTION_START.equals(i.getAction())) {
            start();
            finish();
            return;
        }
        Uri u = i.getData();
        if (u != null && "sabaii-widget".equals(u.getScheme()) && "link".equals(u.getHost()) && accept(u.getQueryParameter("n"), u.getQueryParameter("k"))) {
            Toast.makeText(this, "เชื่อมวิดเจ็ตแล้ว", Toast.LENGTH_SHORT).show();
            Links.refreshAll(this);
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
                return; // finish ใน onRequestPermissionsResult
            }
        }
        finish();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        QuickNote.refresh(this);
        finish();
    }

    private void start() {
        byte[] b = new byte[24];
        new SecureRandom().nextBytes(b);
        String n = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        WidgetApi.prefs(this).edit().putString("nonce", n).putLong("nonce_at", System.currentTimeMillis()).apply();
        startActivity(Links.open(this, "#/widget-link?n=" + n));
    }

    private boolean accept(String n, String k) {
        String want = WidgetApi.prefs(this).getString("nonce", null);
        long at = WidgetApi.prefs(this).getLong("nonce_at", 0);
        if (want == null || n == null || k == null || !want.equals(n) || System.currentTimeMillis() - at > TTL) return false;
        if (!k.matches("^[0-9a-f]{64}$")) return false;
        WidgetApi.prefs(this).edit().remove("nonce").remove("nonce_at").putString("key", k).remove("feed").apply();
        return true;
    }
}
