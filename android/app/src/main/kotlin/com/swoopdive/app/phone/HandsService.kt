package com.swoopdive.app.phone

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.accessibilityservice.GestureDescription
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * SwoopDive's hands and eyes on the phone. Android starts this service when the person has switched it on in the accessibility settings, and only then.
 * Without a job it hears of no event and reads nothing.
 */
class HandsService : AccessibilityService() {
    private val main = Handler(Looper.getMainLooper())
    lateinit var desk: Desk private set

    /** When something on the screen changed last, on the clock that also runs in sleep. */
    @Volatile var changedAt = 0L; private set
    @Volatile var pageClass = ""; private set
    @Volatile var pagePackage = ""; private set

    private val screenOff = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { val on = i.action != Intent.ACTION_SCREEN_OFF; if (!on) desk.stop(); desk.screen(on) } }

    override fun onServiceConnected() {
        super.onServiceConnected()
        desk = Desk(this); live = this
        listen(false)
        // Switching the screen off is one more way to stop at once.
        registerReceiver(screenOff, IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_USER_PRESENT) })
        desk.begin(); onLive?.invoke()
    }

    /** Events are only asked for while a job runs. */
    fun listen(on: Boolean) {
        val i = serviceInfo ?: return
        i.eventTypes = if (on) AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED or AccessibilityEvent.TYPE_WINDOWS_CHANGED or AccessibilityEvent.TYPE_VIEW_SCROLLED else 0
        i.flags = AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS or AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS or
            (if (on && Build.VERSION.SDK_INT >= 33) AccessibilityServiceInfo.FLAG_INPUT_METHOD_EDITOR else 0)
        i.notificationTimeout = 30
        serviceInfo = i
        if (!on) { pageClass = ""; pagePackage = "" }
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent) {
        if (e.packageName?.toString() == packageName) return // its own box and pointer
        changedAt = SystemClock.uptimeMillis()
        if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) { val c = e.className?.toString() ?: ""; if (c.contains('.') && !c.startsWith("android.widget.") && !c.startsWith("android.view.")) { pageClass = c; pagePackage = e.packageName?.toString() ?: "" } }
    }
    override fun onInterrupt() {}

    override fun onUnbind(intent: Intent?): Boolean { gone(); return super.onUnbind(intent) }
    override fun onDestroy() { gone(); super.onDestroy() }
    private fun gone() {
        if (live !== this) return
        live = null; try { unregisterReceiver(screenOff) } catch (_: IllegalArgumentException) {}
        desk.close(); onLive?.invoke()
    }

    /** Carries out the gesture and waits for its end. false: Android broke it off. */
    fun gesture(g: GestureDescription, mostMs: Long): Boolean {
        val end = CountDownLatch(1); var ok = false
        val told = dispatchGesture(g, object : GestureResultCallback() {
            override fun onCompleted(d: GestureDescription?) { ok = true; end.countDown() }
            override fun onCancelled(d: GestureDescription?) { end.countDown() }
        }, main)
        return told && end.await(mostMs, TimeUnit.MILLISECONDS) && ok
    }

    /** Where pictures come from: this phone's screen. The tests on a computer put their own screen here. */
    internal var camera: () -> Bitmap? = ::shot
    /** A picture of the whole screen, or null. Android allows only a few in a second. */
    private fun shot(): Bitmap? {
        for (i in 1..4) {
            val end = CountDownLatch(1); var out: Bitmap? = null; var again = false
            takeScreenshot(Display.DEFAULT_DISPLAY, mainExecutor, object : TakeScreenshotCallback {
                override fun onSuccess(r: ScreenshotResult) {
                    try { r.hardwareBuffer.use { b -> out = Bitmap.wrapHardwareBuffer(b, r.colorSpace)?.let { hard -> hard.copy(Bitmap.Config.ARGB_8888, true).also { hard.recycle() } } } }
                    catch (_: RuntimeException) {} // then there is no picture, and the AI is told so
                    finally { end.countDown() }
                }
                override fun onFailure(code: Int) { again = code == ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT; end.countDown() }
            })
            end.await(4, TimeUnit.SECONDS)
            if (out != null || !again) return out
            Thread.sleep(400)
        }
        return null
    }

    companion object {
        /** The running service, when the person has switched it on. */
        @Volatile var live: HandsService? = null; private set
        var onLive: (() -> Unit)? = null
        /** Has the person switched it on in the settings? It may still not run, for example after an update. */
        fun switchedOn(c: Context): Boolean {
            val me = ComponentName(c, HandsService::class.java)
            return (Settings.Secure.getString(c.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: "").split(':').any { ComponentName.unflattenFromString(it) == me }
        }
    }
}
