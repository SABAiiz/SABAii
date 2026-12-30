package app.sabaii;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * วิดเจ็ต SABAii คุยกับ Supabase ด้วย "กุญแจวิดเจ็ต" ของเครื่องนี้ (supabase/migrations/20261216_0029_widget.sql)
 * กุญแจทำได้แค่ widget_feed · widget_add (widget_done ยังมีในฐานข้อมูลสำหรับแอปรุ่นเก่า) · เก็บใน SharedPreferences ของแอป (แอปอื่นอ่านไม่ได้)
 */
final class WidgetApi {
    static final String HOST = "https://www.sabaii.app/app/";
    private static final String RPC = "https://mojdvfzalfemenpxsoub.supabase.co/rest/v1/rpc/";
    // คีย์สาธารณะเดียวกับในเว็บ (src/data/cloud.js) · สิทธิ์จริงคุมด้วยฟังก์ชันในฐานข้อมูล
    private static final String APIKEY = "sb_publishable_fEGsNd2FTZw-7mLK90Nlhg_rmulCvqC";
    private static final String PREFS = "sabaii_widget";

    /** กุญแจใช้ไม่ได้แล้ว (ออกจากระบบ/ลบบัญชี/ถูกแทนที่) */
    static final class Unlinked extends IOException {
        Unlinked() { super("widget key invalid"); }
    }

    private WidgetApi() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String key(Context c) { return prefs(c).getString("key", null); }

    static boolean linked(Context c) { return key(c) != null; }

    static void unlink(Context c) {
        prefs(c).edit().remove("key").remove("feed").apply();
    }

    /** งานที่ยังไม่เสร็จ (เก็บสำเนาไว้แสดงตอนไม่มีเน็ต) */
    static JSONObject feed(Context c) throws IOException {
        JSONObject body = new JSONObject();
        put(body, "p_key", key(c));
        String out = call(c, "widget_feed", body);
        try {
            JSONObject feed = new JSONObject(out);
            // จำว่าไม่มีงานค้างมาตั้งแต่เมื่อไหร่ (การ์ด "มีการบ้านไหม") · มีงานใหม่ = เริ่มนับใหม่
            if (feed.optInt("open", 0) == 0) {
                JSONObject old = cachedFeed(c);
                long since = old == null ? 0 : old.optLong("empty_since", 0);
                feed.put("empty_since", since > 0 ? since : System.currentTimeMillis());
            }
            prefs(c).edit().putString("feed", feed.toString()).putLong("feed_at", System.currentTimeMillis()).apply();
            return feed;
        } catch (Exception e) {
            throw new IOException("bad feed");
        }
    }

    static JSONObject cachedFeed(Context c) {
        String s = prefs(c).getString("feed", null);
        if (s == null) return null;
        try { return new JSONObject(s); } catch (Exception e) { return null; }
    }

    static void add(Context c, String text) throws IOException {
        JSONObject body = new JSONObject();
        put(body, "p_key", key(c));
        put(body, "p_text", text);
        call(c, "widget_add", body);
    }

    private static void put(JSONObject o, String k, String v) {
        try { o.put(k, v); } catch (Exception ignored) { }
    }

    private static String call(Context c, String fn, JSONObject body) throws IOException {
        if (key(c) == null) throw new Unlinked();
        HttpURLConnection con = (HttpURLConnection) new URL(RPC + fn).openConnection();
        try {
            con.setConnectTimeout(8000);
            con.setReadTimeout(8000);
            con.setRequestMethod("POST");
            con.setDoOutput(true);
            con.setRequestProperty("apikey", APIKEY);
            con.setRequestProperty("Content-Type", "application/json");
            con.setRequestProperty("Accept", "application/json");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = con.getOutputStream()) { os.write(bytes); }
            int code = con.getResponseCode();
            InputStream in = code < 400 ? con.getInputStream() : con.getErrorStream();
            String text = read(in);
            if (code >= 400) {
                if (text.contains("widget key invalid")) { unlink(c); throw new Unlinked(); }
                throw new IOException("HTTP " + code);
            }
            return text;
        } finally {
            con.disconnect();
        }
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream s = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = s.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
