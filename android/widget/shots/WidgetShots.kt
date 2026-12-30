package app.sabaii

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/** ภาพวิดเจ็ตจริง (RemoteViews เดียวกับที่แอปส่งให้หน้าจอโฮม) */
class WidgetShots {
    @get:Rule
    val paparazzi = Paparazzi(deviceConfig = DeviceConfig.PIXEL_5, theme = "android:Theme.Material.Light.NoActionBar", appCompatEnabled = false, useDeviceResolution = true)

    private fun Context.dp(v: Int) = Math.round(v * resources.displayMetrics.density)

    private fun Context.sized(v: View, w: Int, h: Int) = v.apply { layoutParams = LinearLayout.LayoutParams(dp(w), dp(h)) }
    private fun Context.screen(bg: String = "#23365F") = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(Color.parseColor(bg))
        setPadding(dp(20), dp(56), dp(20), dp(16))
    }
    private fun Context.label(t: String) = TextView(this).apply {
        text = t; setTextColor(Color.parseColor("#C9D3EC")); textSize = 14f
        setPadding(dp(6), dp(22), 0, dp(8))
    }
    private fun Context.appIcon(name: String) = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
        addView(View(context).apply { background = GradientDrawable().apply { cornerRadius = dp(18).toFloat(); setColor(Color.parseColor("#3B5084")) } }, LinearLayout.LayoutParams(dp(56), dp(56)))
        addView(TextView(context).apply { text = name; setTextColor(Color.WHITE); textSize = 12f; gravity = Gravity.CENTER; setPadding(0, dp(6), 0, 0) })
    }

    @Test
    fun home() = homeOn("#23365F", "1-home")

    @Test
    fun homeLight() = homeOn("#B9CBE6", "1-home-light")

    private fun homeOn(bg: String, name: String) {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen(bg)
        s.addView(c.sized(TasksWidget.build(c, one(1, "ใบงานคณิต บทที่ 3"), true, 352, 292).apply(c, host), 352, 292))
        val row = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, c.dp(16), 0, 0) }
        row.addView(c.sized(QuickAddWidget.build(c, 170, 170).apply(c, host), 170, 170))
        val icons = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; setPadding(c.dp(14), c.dp(6), 0, 0) }
        listOf(listOf("แชท", "รูป"), listOf("เพลง", "กล้อง")).forEach { pair ->
            icons.addView(LinearLayout(c).apply {
                orientation = LinearLayout.HORIZONTAL; setPadding(0, 0, 0, c.dp(12))
                pair.forEach { addView(c.appIcon(it), LinearLayout.LayoutParams(c.dp(80), LinearLayout.LayoutParams.WRAP_CONTENT)) }
            })
        }
        row.addView(icons)
        s.addView(row)
        paparazzi.snapshot(s, name)
    }

    private fun one(n: Int?, title: String, time: String? = null): JSONObject {
        val due = n?.let { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, it) }.time) }
        fun q(s: String?) = if (s == null) "null" else "\"$s\""
        return JSONObject("""{"open":3,"tasks":[{"id":"a","title":"$title","subject":null,"color":null,"due_date":${q(due)},"due_time":${q(time)}}]}""")
    }
    private fun empty(days: Int) = JSONObject("""{"open":0,"tasks":[],"empty_since":${System.currentTimeMillis() - days * 86400000L - 5000}}""")

    private fun stack(name: String, w: Int, h: Int, bg: String, vararg f: JSONObject?) {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen(bg)
        f.forEach { s.addView(c.sized(TasksWidget.build(c, it, true, w, h).apply(c, host), w, h)); s.addView(View(c), LinearLayout.LayoutParams(1, c.dp(14))) }
        paparazzi.snapshot(s, name)
    }

    /** 6 อารมณ์ ขนาด 4×2 */
    @Test
    fun moods() = stack("2-moods", 352, 164, "#EEF1F6", one(4, "โครงงานวิทย์ กลุ่ม 4"), one(1, "ใบงานคณิต บทที่ 3"), one(0, "เรียงความครอบครัวฉัน", "08:30"), one(-2, "แผนที่ประเทศเพื่อนบ้าน"))

    @Test
    fun calm() = stack("3-calm", 352, 164, "#EEF1F6", empty(0), empty(5), one(null, "อ่านหนังสือนอกเวลา"), one(1, "สอบย่อยฟิสิกส์ บทที่ 4", "10:20"))

    /** ชื่อยาว เลขยาว จอแคบ เตี้ยสุด: ข้อความต้องไม่ชนตัวละคร */
    @Test
    fun tight() = stack("4-tight", 300, 150, "#23365F", one(128, "รายงานประวัติศาสตร์ท้องถิ่น พร้อมภาพถ่ายและแผนที่"), one(-34, "รายงานประวัติศาสตร์ท้องถิ่น พร้อมภาพถ่าย"), one(1, "รายงานประวัติศาสตร์ท้องถิ่น", "16:30"), null)

    @Test
    fun sizes() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        s.addView(c.label("ครั้งแรก: ยังไม่เชื่อมบัญชี"))
        s.addView(c.sized(TasksWidget.build(c, null, false, 352, 292).apply(c, host), 352, 292))
        s.addView(c.label("เตี้ยสุด"))
        s.addView(c.sized(TasksWidget.build(c, one(0, "เรียงความครอบครัวฉัน"), true, 352, 110).apply(c, host), 352, 110))
        s.addView(c.label("จดงาน ขนาดเล็กสุด"))
        s.addView(c.sized(QuickAddWidget.build(c, 130, 130).apply(c, host), 130, 130))
        paparazzi.snapshot(s, "5-sizes")
    }
}
