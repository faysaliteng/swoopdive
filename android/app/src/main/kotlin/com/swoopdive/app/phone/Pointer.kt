package com.swoopdive.app.phone

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.view.animation.PathInterpolator
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.hypot

/** SwoopDive's own pointer. It lies over everything, takes no touch, and is seen at every place that is clicked, pulled or written into. */
class Pointer(private val c: Context, private val on: Sheets) : Dot {
    private val main = Handler(Looper.getMainLooper())
    private var view: Sheet? = null

    override fun show() = onMain { if (view == null) view = Sheet(c).also { on.put(it) } }
    override fun remove() = onMain { view?.let { on.take(it) }; view = null }
    override fun hide(on: Boolean) = onMain { view?.alpha = if (on) 0f else 1f }

    override fun go(x: Float, y: Float) {
        val v = view ?: return; val far = hypot(x - v.px, y - v.py); if (far < 3) return
        val ms = (70 + far * 0.1f).toLong().coerceIn(90, 240)
        onMain { v.fly(x, y, ms) }; SystemClock.sleep(ms + 12)
    }
    override fun follow(points: List<Pair<Float, Float>>, ms: Long) { val v = view ?: return; main.post { v.follow(points, ms) } }
    override fun press(on: Boolean) { val v = view ?: return; main.post { v.press(on) } }
    override fun writes(on: Boolean) { val v = view ?: return; main.post { v.writing = on; v.invalidate() } }

    private fun onMain(f: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) return f()
        val l = CountDownLatch(1); main.post { try { f() } finally { l.countDown() } }; l.await(1500, TimeUnit.MILLISECONDS)
    }

    private class Sheet(c: Context) : View(c) {
        private val d = c.resources.displayMetrics.density
        var px = c.resources.displayMetrics.widthPixels * 0.5f; var py = c.resources.displayMetrics.heightPixels * 0.62f
        var writing = false
        private var down = false; private var ring = 1f; private var trail = Path(); private var drawn = false; private var trailAlpha = 0f
        private val off = IntArray(2)
        private val arrow = Path().apply { moveTo(0f, 0f); lineTo(0f, 20.5f * d); lineTo(5.4f * d, 15.8f * d); lineTo(9f * d, 23.6f * d); lineTo(12.6f * d, 22f * d); lineTo(9.1f * d, 14.4f * d); lineTo(16f * d, 13.9f * d); close() }
        private val wave = Path().apply { moveTo(2.4f * d, 10.4f * d); cubicTo(4.4f * d, 8.4f * d, 6f * d, 8.6f * d, 7.4f * d, 10.2f * d); cubicTo(8.6f * d, 11.6f * d, 10f * d, 12f * d, 11.4f * d, 11.2f * d) }
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = LinearGradient(0f, 0f, 0f, 24 * d, Color.rgb(26, 204, 184), Color.rgb(8, 46, 107), Shader.TileMode.CLAMP) }
        private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 1.7f * d; color = Color.WHITE; strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND; setShadowLayer(3f * d, 0f, 1f * d, Color.argb(120, 0, 10, 30)) }
        private val light = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
        private val ease = PathInterpolator(0.3f, 0f, 0.15f, 1f); private var run: ValueAnimator? = null

        fun fly(x: Float, y: Float, ms: Long) {
            run?.cancel(); val fx = px; val fy = py; val bend = hypot(x - fx, y - fy) * 0.07f; val nx = -(y - fy); val ny = x - fx; val n = hypot(nx, ny).coerceAtLeast(1f)
            run = ValueAnimator.ofFloat(0f, 1f).apply { duration = ms; interpolator = ease; addUpdateListener { val t = it.animatedValue as Float; val b = 4 * t * (1 - t) * bend; px = fx + (x - fx) * t + nx / n * b; py = fy + (y - fy) * t + ny / n * b; invalidate() }; start() }
        }
        fun follow(pts: List<Pair<Float, Float>>, ms: Long) {
            run?.cancel(); trail = Path().apply { moveTo(pts[0].first, pts[0].second); pts.drop(1).forEach { lineTo(it.first, it.second) } }
            val m = android.graphics.PathMeasure(trail, false); val long = m.length; val at = FloatArray(2); val seen = Path(); val whole = trail; drawn = true; trailAlpha = 1f
            run = ValueAnimator.ofFloat(0f, 1f).apply { duration = ms.coerceAtLeast(30); interpolator = null; addUpdateListener { val t = it.animatedValue as Float; m.getPosTan(long * t, at, null); px = at[0]; py = at[1]; seen.rewind(); m.getSegment(0f, long * t, seen, true); trail = seen; invalidate() }; start() }
            if (whole.isEmpty) drawn = false
        }
        fun press(on: Boolean) {
            down = on
            if (on) ValueAnimator.ofFloat(0f, 1f).apply { duration = 420; addUpdateListener { ring = it.animatedValue as Float; invalidate() }; start() }
            else if (drawn) ValueAnimator.ofFloat(1f, 0f).apply { duration = 350; addUpdateListener { trailAlpha = it.animatedValue as Float; if (trailAlpha == 0f) drawn = false; invalidate() }; start() }
            invalidate()
        }
        override fun onDraw(c: Canvas) {
            getLocationOnScreen(off); c.save(); c.translate(-off[0].toFloat(), -off[1].toFloat())
            if (drawn) { light.color = Glass.RING; light.alpha = (150 * trailAlpha).toInt(); light.strokeWidth = 3 * d; light.strokeCap = Paint.Cap.ROUND; c.drawPath(trail, light) }
            if (ring < 1f) { light.color = Glass.RING; light.alpha = (230 * (1 - ring)).toInt(); light.strokeWidth = (3.4f - 2.4f * ring) * d; c.drawCircle(px, py, (5 + 19 * ring) * d, light) }
            c.translate(px, py); if (down) c.scale(1.12f, 1.12f) else c.scale(1.28f, 1.28f)
            c.drawPath(arrow, edge); c.drawPath(arrow, fill)
            light.color = Color.WHITE; light.alpha = 235; light.strokeWidth = 1.5f * d; light.strokeCap = Paint.Cap.ROUND; c.drawPath(wave, light)
            if (writing) { light.color = Glass.SEA; light.strokeWidth = 2 * d; for (i in 0..2) c.drawPoint((20 + i * 6) * d, 22 * d, light.apply { strokeWidth = 4 * d }) }
            c.restore()
        }
    }
}
