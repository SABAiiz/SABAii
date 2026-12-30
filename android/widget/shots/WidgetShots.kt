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

    private fun feed(): JSONObject {
        val cal = Calendar.getInstance()
        val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val t0 = f.format(cal.time)
        cal.add(Calendar.DAY_OF_MONTH, 1); val t2 = f.format(cal.time)
        cal.add(Calendar.DAY_OF_MONTH, 2); val t3 = f.format(cal.time)
        return JSONObject("""{"open":5,"tasks":[
          {"id":"b","title":"เรียงความ ครอบครัวฉัน","subject":"ภาษาไทย","color":"#E45465","due_date":"$t0","due_time":"08:30"},
          {"id":"a","title":"ใบงานคณิต บทที่ 3","subject":"คณิตศาสตร์","color":"#1769D2","due_date":"$t2","due_time":null},
          {"id":"c","title":"โครงงานวิทย์ กลุ่ม 4","subject":"วิทยาศาสตร์","color":"#16B76A","due_date":"$t3","due_time":null}]}""")
    }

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
        s.addView(c.sized(TasksWidget.build(c, feed(), null, true, 352, 292).apply(c, host), 352, 292))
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

    @Test
    fun states() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        s.addView(c.label("แตะวงกลม = ส่งแล้ว (ขึ้นบัญชีทันที)"))
        s.addView(c.sized(TasksWidget.build(c, feed(), "b", true, 352, 292).apply(c, host), 352, 292))
        s.addView(c.label("ไม่มีงานค้าง"))
        s.addView(c.sized(TasksWidget.build(c, JSONObject("{\"open\":0,\"tasks\":[]}"), null, true, 352, 292).apply(c, host), 352, 292))
        paparazzi.snapshot(s, "2-states")
    }

    /** งานน้อย · สีการ์ดตามวิชา */
    @Test
    fun few() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val d3 = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, 3) }
        val d1 = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, 1) }
        s.addView(c.label("งานเดียว ไม่มีวิชา"))
        s.addView(c.sized(TasksWidget.build(c, JSONObject("""{"open":1,"tasks":[{"id":"n","title":"นาฏศิลป์","subject":null,"color":null,"due_date":"${f.format(d3.time)}","due_time":null}]}"""), null, true, 352, 292).apply(c, host), 352, 292))
        s.addView(c.label("สองงาน"))
        s.addView(c.sized(TasksWidget.build(c, JSONObject("""{"open":2,"tasks":[{"id":"a","title":"ใบงานคณิต บทที่ 3","subject":"คณิตศาสตร์","color":"#1769D2","due_date":"${f.format(d1.time)}","due_time":null},{"id":"n","title":"นาฏศิลป์","subject":null,"color":null,"due_date":"${f.format(d3.time)}","due_time":null}]}"""), null, true, 352, 292).apply(c, host), 352, 292))
        paparazzi.snapshot(s, "3-few")
    }

    /** 0.99.104 ชื่องานยาว เลยกำหนด และวิดเจ็ตที่ย่อแคบ: ข้อความต้องไม่ชนวันส่ง */
    @Test
    fun tight() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        val f = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        fun day(n: Int) = f.format(Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, n) }.time)
        val long = JSONObject("""{"open":9,"tasks":[
          {"id":"a","title":"รายงานประวัติศาสตร์ท้องถิ่น พร้อมรูปถ่ายและบรรณานุกรม","subject":"ประวัติศาสตร์และหน้าที่พลเมือง","color":"#F4A340","due_date":"${day(-1)}","due_time":"16:00"},
          {"id":"b","title":"สอบย่อยบทที่ 4","subject":"คณิตศาสตร์","color":"#1769D2","due_date":"${day(12)}","due_time":"09:20"},
          {"id":"c","title":"อ่านหนังสือนอกเวลา","subject":null,"color":null,"due_date":null,"due_time":null}]}""")
        s.addView(c.label("ชื่อยาว · เลยกำหนด · ไม่มีวันส่ง"))
        s.addView(c.sized(TasksWidget.build(c, long, null, true, 352, 292).apply(c, host), 352, 292))
        s.addView(c.label("ย่อแคบ"))
        s.addView(c.sized(TasksWidget.build(c, long, null, true, 290, 240).apply(c, host), 290, 240))
        paparazzi.snapshot(s, "4-tight")
    }

    /** ยังไม่เชื่อมบัญชี · งานไม่มีวันส่ง */
    @Test
    fun first() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        s.addView(c.label("ครั้งแรก: ยังไม่เชื่อมบัญชี"))
        s.addView(c.sized(TasksWidget.build(c, null, null, false, 352, 292).apply(c, host), 352, 292))
        s.addView(c.label("ไม่มีวันส่ง"))
        s.addView(c.sized(TasksWidget.build(c, JSONObject("""{"open":12,"tasks":[{"id":"c","title":"อ่านหนังสือนอกเวลา","subject":"ภาษาอังกฤษ","color":"#8B5CF6","due_date":null,"due_time":null}]}"""), null, true, 352, 292).apply(c, host), 352, 292))
        paparazzi.snapshot(s, "5-first")
    }

    /** ย่อเหลือ 2 แถว = ไม่มีการ์ดสมุด */
    @Test
    fun small() {
        val c = paparazzi.context
        val host = FrameLayout(c)
        val s = c.screen()
        s.addView(c.label("4×2"))
        s.addView(c.sized(TasksWidget.build(c, feed(), null, true, 352, 196).apply(c, host), 352, 196))
        s.addView(c.label("เตี้ยสุด"))
        s.addView(c.sized(TasksWidget.build(c, feed(), null, true, 352, 150).apply(c, host), 352, 150))
        s.addView(c.label("จดงาน ขนาดเล็กสุด"))
        s.addView(c.sized(QuickAddWidget.build(c, 130, 130).apply(c, host), 130, 130))
        paparazzi.snapshot(s, "6-small")
    }
}
