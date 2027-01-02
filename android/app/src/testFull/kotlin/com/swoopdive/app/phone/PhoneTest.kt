package com.swoopdive.app.phone

import android.accessibilityservice.AccessibilityService
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.PathMeasure
import android.graphics.Rect
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.TextView
import com.sun.net.httpserver.HttpServer
import com.swoopdive.app.core.*
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowAccessibilityService
import java.io.File
import java.net.InetSocketAddress
import java.time.Duration

/** The windows of the phone change at one stroke, as they do on a real one: the job reads them on its own thread. */
@Implements(AccessibilityService::class) class Phone : ShadowAccessibilityService() {
    @Implementation override fun getWindows(): List<AccessibilityWindowInfo> = now
    companion object { @Volatile var now = listOf<AccessibilityWindowInfo>() }
}

/**
 * The service, its hands, the box and the pointer with Android's own code (Robolectric), and an app made of nodes: whole jobs from the order to the gesture.
 * What only a phone can tell, whether the gestures arrive and what a real app says about itself, these tests do not prove.
 */
@RunWith(RobolectricTestRunner::class) @Config(sdk = [36], shadows = [Phone::class], qualifiers = "w411dp-h914dp-420dpi") @GraphicsMode(GraphicsMode.Mode.NATIVE)
class PhoneTest {
    private lateinit var s: HandsService; private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0); private val asked = ArrayList<String>(); private var answers = listOf<String>(); private var gap = 0L
    private val shown = ArrayList<Shown>(); @Volatile private var end: Outcome? = null

    // The app on this phone: a chat.
    private var sent = false; private var text = ""; private var focused = false; private var wifi = false; private var pkg = "com.example.chat"; private val taps = ArrayList<Pair<Int, Int>>()
    private fun node(cls: String, t: String, r: Rect, f: AccessibilityNodeInfo.() -> Unit = {}) = AccessibilityNodeInfo().apply { className = cls; packageName = pkg; this.text = t; setBoundsInScreen(r); isVisibleToUser = true; isEnabled = true; f() }
    private val fieldAt = Rect(40, 1500, 800, 1640); private val sendAt = Rect(840, 1500, 1040, 1640); private val wifiAt = Rect(40, 400, 1040, 560)
    private fun app(): AccessibilityWindowInfo {
        val root = node("android.widget.FrameLayout", "", Rect(0, 0, 1080, 2400)); val kids = shadowOf(root)
        kids.addChild(node("android.widget.TextView", "Kim", Rect(40, 200, 400, 280)))
        kids.addChild(node("android.widget.Switch", "Wi-Fi", wifiAt) { isClickable = true; isCheckable = true; @Suppress("DEPRECATION") run { isChecked = wifi } })
        if (sent) kids.addChild(node("android.widget.TextView", "Sent at 9:41", Rect(40, 700, 500, 780)))
        kids.addChild(node("android.widget.EditText", text, fieldAt) { isEditable = true; isClickable = true; isFocused = focused; hintText = "Message"; addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_TEXT); shadowOf(this).setOnPerformActionListener { a, b -> if (a == AccessibilityNodeInfo.ACTION_SET_TEXT) { this@PhoneTest.text = b.getCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE).toString(); true } else a == AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.id } })
        kids.addChild(node("android.widget.Button", "Send", sendAt) { isClickable = true }); more.forEach { kids.addChild(it) }
        return AccessibilityWindowInfo().also { w -> shadowOf(w).apply { setRoot(root); setId(7); setLayer(3); setType(AccessibilityWindowInfo.TYPE_APPLICATION); setBoundsInScreen(Rect(0, 0, 1080, 2400)); setActive(true); setFocused(true); setTitle("Chat") } }
    }
    private var more = listOf<AccessibilityNodeInfo>()
    private var besides: () -> List<AccessibilityWindowInfo> = { emptyList() }
    private fun window(n: Int, at: Rect, root: AccessibilityNodeInfo?) = AccessibilityWindowInfo().also { w -> shadowOf(w).apply { root?.let { setRoot(it) }; setId(n); setLayer(1); setType(AccessibilityWindowInfo.TYPE_APPLICATION); setBoundsInScreen(at) } }
    private var done = 0
    /** So many gestures come down on the box, as on a phone that is too busy to move it away in time. */
    private var inWay = 0
    private fun touch(v: View, rawX: Float, rawY: Float) {
        val b = box(); val at = IntArray(2).also { a -> var x: View? = v; while (x != null && x !== b) { a[0] += x.left; a[1] += x.top; x = x.parent as? View } }; val t = SystemClock.uptimeMillis()
        for (a in listOf(android.view.MotionEvent.ACTION_DOWN, android.view.MotionEvent.ACTION_UP)) { val e = android.view.MotionEvent.obtain(t, t, a, rawX, rawY, 0); e.offsetLocation(at[0] + v.width / 2f - rawX, at[1] + v.height / 2f - rawY); b.dispatchTouchEvent(e); e.recycle() }
    }
    /** What a phone does with a gesture: whatever lies under it is pressed. The box is no part of the app. */
    private fun world() {
        val sh = shadowOf(s as AccessibilityService); val g = sh.gesturesDispatched
        while (done < g.size) {
            val d = g[done++]; val at = FloatArray(2); PathMeasure(android.graphics.Path(d.description().getStroke(0).path).apply { lineTo(-1f, -1f) }, false).getPosTan(0f, at, null); val x = at[0].toInt(); val y = at[1].toInt(); taps += x to y
            if (inWay > 0) { inWay--; touch(find(box()) { it is android.widget.EditText }!!, at[0], at[1]); d.callback()?.onCompleted(d.description()); continue }
            if (keysFor > 0 && y >= 1400) { keysHit++; d.callback()?.onCompleted(d.description()); continue }
            if (fieldAt.contains(x, y)) focused = true else if (sendAt.contains(x, y)) sent = true else if (wifiAt.contains(x, y)) wifi = !wifi
            d.callback()?.onCompleted(d.description())
        }
        if (keysFor > 0 && shown.lastOrNull()?.phase == Phase.WORKING) keysFor--
        Phone.now = listOf(app()) + besides() + if (keysFor > 0) listOf(window(9, Rect(0, 1400, 1080, 2400), null).also { shadowOf(it).setType(AccessibilityWindowInfo.TYPE_INPUT_METHOD) }) else emptyList()
    }
    /** So many turns long the phone's keyboard still lies over the lower part of the screen after SwoopDive works again, and so many fingers came down on it. */
    private var keysFor = 0; private var keysHit = 0
    private fun turn(ms: Long = 10) { world(); shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms)); Thread.sleep(3) }
    private fun until(what: String, most: Long = 20000, f: () -> Boolean) { val e = System.currentTimeMillis() + most; while (!f()) { turn(); assertTrue("never: $what; the box: ${shown.lastOrNull()}; the end: $end; the AI was told: $asked", System.currentTimeMillis() < e) } }

    @Before fun start() {
        server.createContext("/v1/chat/completions") { x ->
            val m = JSONObject(x.requestBody.reader().readText()).getJSONArray("messages"); synchronized(asked) { asked += m.getJSONObject(m.length() - 1).get("content").toString() }
            x.responseHeaders.add("content-type", "text/event-stream"); x.sendResponseHeaders(200, 0)
            try { for (l in answers.getOrElse(asked.size - 1) { "stop The script is at its end." }.split("\n")) { x.responseBody.write(("data: " + JSONObject().put("choices", JSONArray().put(JSONObject().put("delta", JSONObject().put("content", l + "\n")))) + "\n\n").toByteArray()); x.responseBody.flush(); Thread.sleep(gap) } } catch (_: java.io.IOException) {}; x.close()
        }; server.executor = java.util.concurrent.Executors.newCachedThreadPool(); server.start()
        Store.anew(); aloud.clear(); Mouth.watch = { aloud += it }
        s = Robolectric.buildService(HandsService::class.java).create().get(); shadowOf(s as AccessibilityService).setCanDispatchGestures(true)
        HandsService::class.java.getDeclaredMethod("onServiceConnected").apply { isAccessible = true }.invoke(s)
        Desk.gates = { NodeGate } // a web view here only looks like one
        Desk.watch = object : Desk.Watch { override fun shown(s: Shown) { shown += s }; override fun ended(o: Outcome) { end = o }; override fun picture(jpeg: ByteArray) {} }
        s.desk.mode(Mode.ASK)
    }
    @After fun stop() { s.desk.close(); server.stop(0); Desk.watch = null; Mouth.watch = null }

    private val aloud = ArrayList<String>()
    /** The ear of the desk, which the test speaks to in place of a recognition. */
    private val ear: Hearing get() = s.desk.javaClass.getDeclaredField("hearing").apply { isAccessible = true }.get(s.desk) as Hearing
    private fun account() = s.desk.prefs.apply { agreed = true; named = true; service = "other"; url = "http://127.0.0.1:${server.address.port}/v1"; model = "script" }
    private fun pass(ms: Long) { var n = 0L; while (n < ms) { turn(50); ear.tick(); n += 50 } }

    private fun job(order: String, vararg a: String) { answers = a.toList(); world(); s.desk.start(order, AiAccount("http://127.0.0.1:${server.address.port}/v1", "script", "x")) }
    private fun views(): List<View> = org.robolectric.shadow.api.Shadow.extract<org.robolectric.shadows.ShadowWindowManagerImpl>(s.getSystemService(WindowManager::class.java)).views
    private fun box(): View = views().first { find(it) { v -> v is TextView && v.text.toString() == "Ask first" } != null }
    private fun pointer(n: String): Float { val p = views().first { it.javaClass.simpleName == "Sheet" }; return p.javaClass.getDeclaredField(n).apply { isAccessible = true }.getFloat(p) }
    private fun find(v: View, f: (View) -> Boolean): View? = if (f(v)) v else (v as? ViewGroup)?.let { g -> (0 until g.childCount).firstNotNullOfOrNull { find(g.getChildAt(it), f) } }
    private fun press(t: String) { val v = find(box()) { it is TextView && it.text.toString() == t && it.isShown || it.contentDescription == t && it.isShown }; assertNotNull("no \"$t\" in the box: ${words()}", v); v!!.performClick() }
    private fun words(): String { val out = ArrayList<String>(); fun go(v: View) { if (v.visibility != View.VISIBLE) return; if (v is TextView && v.text.isNotEmpty()) out += v.text.toString(); if (v is ViewGroup) for (i in 0 until v.childCount) go(v.getChildAt(i)) }; go(box()); return out.joinToString(" | ") }
    /** The box as it looks, for people to look at: build/pictures. */
    private fun picture(name: String) {
        val b = box(); shadowOf(Looper.getMainLooper()).idle(); val p = b.layoutParams as WindowManager.LayoutParams
        b.measure(View.MeasureSpec.makeMeasureSpec(p.width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(2400, View.MeasureSpec.AT_MOST)); b.layout(0, 0, b.measuredWidth, b.measuredHeight)
        val m = Bitmap.createBitmap(b.width + 80, b.height + 80, Bitmap.Config.ARGB_8888); val c = Canvas(m); c.drawColor(Color.rgb(214, 224, 236)); c.translate(40f, 40f); b.draw(c)
        File("build/pictures").apply { mkdirs() }.resolve("$name.png").outputStream().use { m.compress(Bitmap.CompressFormat.PNG, 100, it) }; assertTrue(b.height in 100..1500)
    }

    @Test(timeout = 60000) fun `writes and sends with a yes from the box`() {
        job("Tell Kim hello", "fill Message = Hello Kim\nclick Send\ndone Sent at | Kim has your message."); until("the question") { shown.any { it.phase == Phase.ASKING } }; turn()
        assertEquals("Hello Kim", text); assertFalse(sent)
        assertEquals("the pointer stands where the question is about", sendAt.centerX().toFloat(), pointer("px"), 4f); assertEquals(sendAt.centerY().toFloat(), pointer("py"), 4f)
        assertTrue(words(), words().contains("Shall I press “Send”? Then it is sent.")); picture("box-asks"); press("Yes, send"); until("the end") { end != null }; turn()
        assertTrue(end!!.say, end!!.done); assertTrue(sent); assertTrue(words(), words().contains("Kim has your message.")); picture("box-end")
        assertTrue(asked[0], asked[0].contains("\"Message\" text field") && asked[0].contains("\"Wi-Fi\" switch off") && asked[0].contains("The job: Tell Kim hello"))
        // The places the AI is told are those of the smaller picture; the finger goes to those of the screen.
        assertTrue("$taps", taps.any { sendAt.contains(it.first, it.second) && Math.abs(it.first - sendAt.centerX()) < 3 })
    }
    @Test(timeout = 60000) fun `its own finger that lands on the box comes again, the person's does what it does`() {
        fun keyboard() = (box().layoutParams as WindowManager.LayoutParams).flags and WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE == 0
        s.desk.mode(Mode.AUTO); inWay = 3; job("Tell Kim hello", "fill Message = Hello Kim\nclick Send\ndone Sent at | Kim has your message."); until("the end") { assertFalse("the box took the keyboard", keyboard()); end != null }
        assertTrue(end!!.say, end!!.done); assertEquals("Hello Kim", text); assertTrue(sent); assertEquals(0, inWay)
        val p = box().layoutParams as WindowManager.LayoutParams; touch(find(box()) { it is android.widget.EditText }!!, p.x + 200f, p.y + 300f); assertTrue("the person may write", keyboard())
    }
    @Test(timeout = 60000) fun `the box does not grow over what it asks about`() {
        // Just below the box while it works; the box with its question is taller.
        fun place(): Rect { val p = box().layoutParams as WindowManager.LayoutParams; return Rect(p.x, p.y, p.x + box().width, p.y + box().height) }
        for (top in listOf(1900, 1980, 2060, 2140, 2200)) {
            end = null; shown.clear(); val at = Rect(300, top, 600, top + 100); more = listOf(node("android.widget.Button", "Place order", at) { isClickable = true })
            s.desk.mode(Mode.AUTO); synchronized(asked) { asked.clear() }; job("Buy it", "click Place order\nstop Not bought."); until("the question") { shown.any { it.phase == Phase.ASKING } }; repeat(20) { turn() }
            assertTrue("the box has a size: ${place()}", place().height() > 300); assertFalse("the button at $at lies under the box at ${place()}", Rect.intersects(at, place()))
            press("No"); until("the end") { end != null }; repeat(5) { turn() }
        }
    }
    @Test(timeout = 60000) fun `a frame that nobody sees does not hide the field in it`() {
        fun frame(at: Rect, seen: Boolean, name: String) = node("a.b", "", at) { isVisibleToUser = false }.also { shadowOf(it).addChild(node("android.widget.EditText", "", at) { isEditable = true; isClickable = true; hintText = name; isVisibleToUser = seen }) }
        more = listOf(frame(Rect(40, 900, 800, 1040), true, "First name"), frame(Rect(40, 1100, 800, 1240), false, "Not there"), frame(Rect(1200, 900, 1900, 1040), true, "On the next page"),
            node("android.view.View", "S", Rect(40, 1300, 800, 1400)) { isClickable = true; hintText = "Size"; extras.putCharSequence("AccessibilityNodeInfo.chromeRole", "comboBoxSelect") })
        job("Look", "done First name | Seen."); until("the end") { end != null }
        assertTrue(asked[0], asked[0].contains("\"First name\" text field") && asked[0].contains("\"Size\" list to pick from = \"S\"")); assertFalse(asked[0], asked[0].contains("Not there") || asked[0].contains("On the next page"))
    }
    @Test(timeout = 60000) fun `the pointer is where it writes and clicks`() {
        s.desk.mode(Mode.AUTO); job("Wi-Fi on", "on Wi-Fi\nwait 5000"); until("the switch") { wifi }; until("waiting") { shown.last().now == "Waiting" }
        val p = views().first { it.javaClass.simpleName == "Sheet" }
        assertEquals(wifiAt.centerX().toFloat(), pointer("px"), 4f); assertEquals(wifiAt.centerY().toFloat(), pointer("py"), 4f)
        val flags = (p.layoutParams as WindowManager.LayoutParams).flags; assertTrue("it takes no touch", flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE != 0)
        p.measure(View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(2400, View.MeasureSpec.EXACTLY)); p.layout(0, 0, 1080, 2400); val m = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888); Canvas(m).apply { drawColor(Color.rgb(214, 224, 236)); translate(-wifiAt.centerX() + 110f, -wifiAt.centerY() + 110f); p.draw(this) }; File("build/pictures").apply { mkdirs() }.resolve("pointer.png").outputStream().use { m.compress(Bitmap.CompressFormat.PNG, 100, it) }
        picture("box-works"); press("Stop"); val t = System.currentTimeMillis(); until("the end") { end != null }; assertTrue(end!!.stopped); assertTrue(System.currentTimeMillis() - t < 1500); turn(); assertTrue("the pointer is gone", views().none { it.javaClass.simpleName == "Sheet" })
    }
    @Test(timeout = 60000) fun `pause and go on from the box`() {
        s.desk.mode(Mode.AUTO); gap = 150; job("x", "wait 300\non Wi-Fi\nwait 200\noff Wi-Fi\nwait 200\ndone Kim | Done."); until("work") { shown.any { it.now == "Waiting" } }; press("Pause"); turn(); val n = taps.size + 1; picture("box-paused"); repeat(150) { turn() }
        assertTrue(taps.size <= n); assertNull(end); press("Go on"); until("the end") { end != null }; assertTrue(end!!.done); assertFalse(wifi)
    }
    @Test(timeout = 60000) fun `words from the field of the box reach the AI`() {
        gap = 100; job("x", "wait 400\nwait 400\nwait 4000", "done Kim | You said it."); until("work") { shown.any { it.now == "Waiting" } }
        val f = find(box()) { it is android.widget.EditText } as android.widget.EditText; f.setText("make it blue"); press("Send to SwoopDive"); until("the end") { end != null }; assertTrue(asked[1], asked[1].contains("The person says now: make it blue"))
    }
    @Test(timeout = 60000) fun `the switch in the box`() { s.desk.open(); turn(); press("Auto"); assertEquals(Mode.AUTO, s.desk.prefs.mode); press("Ask first"); assertEquals(Mode.ASK, s.desk.prefs.mode); picture("box-idle") }
    @Test(timeout = 60000) fun `the window of a password manager is not read`() { pkg = "com.x8bit.bitwarden"; job("Copy my password", "stop I cannot see it."); until("the end") { end != null }; assertTrue(asked[0], asked[0].contains("hidden from you")); assertFalse(asked[0].contains("Wi-Fi")) }
    @Test(timeout = 60000) fun `after the yes the finger waits until the keyboard is away`() {
        job("Tell Kim hello", "fill Message = Hello Kim\nclick Send\ndone Sent at | Kim has your message."); until("the question") { shown.any { it.phase == Phase.ASKING } }; keysFor = 40; turn(); press("Yes, send"); until("the end") { end != null }; turn()
        assertEquals("fingers on the keyboard", 0, keysHit); assertEquals(0, keysFor); assertTrue(end!!.say, end!!.done); assertTrue(sent)
    }
    @Test(timeout = 60000) fun `a keyboard that stays is never pressed, and the AI is told`() {
        job("Tell Kim hello", "fill Message = Hello Kim\nclick Send\ndone Sent at | Kim has your message."); until("the question") { shown.any { it.phase == Phase.ASKING } }; keysFor = 1000000; turn(); press("Yes, send"); until("the end") { end != null }; turn()
        assertEquals("fingers on the keyboard", 0, keysHit); assertFalse(sent); assertFalse(end!!.done); assertTrue("$asked", asked.any { it.contains("the phone did not take the click") })
    }
    @Test(timeout = 60000) fun `passwords, password managers and windows nobody can read are black in a picture`() {
        val secret = Rect(40, 900, 1040, 1040); val vault = Rect(0, 1700, 1080, 2000); val unknown = Rect(0, 2050, 1080, 2300); val pictures = ArrayList<ByteArray>()
        besides = { listOf(
            window(8, vault, AccessibilityNodeInfo().apply { packageName = "com.x8bit.bitwarden"; setBoundsInScreen(vault); isVisibleToUser = true }), window(9, unknown, null),
            window(10, Rect(0, 850, 1080, 1100), node("android.widget.FrameLayout", "", Rect(0, 850, 1080, 1100)).also { r -> shadowOf(r).addChild(node("android.widget.EditText", "hunter2", secret) { isEditable = true; isPassword = true; hintText = "Password" }) })) }
        s.camera = { Bitmap.createBitmap(1080, 2400, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.WHITE) } }
        Desk.watch = object : Desk.Watch { override fun shown(s: Shown) { shown += s }; override fun ended(o: Outcome) { end = o }; override fun picture(jpeg: ByteArray) { synchronized(pictures) { pictures += jpeg } } }
        job("What is here?", "look", "done Kim | A chat."); until("the end") { end != null }
        val p = android.graphics.BitmapFactory.decodeByteArray(pictures[0], 0, pictures[0].size); fun light(r: Rect) = Color.red(p.getPixel(r.centerX() * p.width / 1080, r.centerY() * p.height / 2400))
        for (r in listOf(secret, vault, unknown)) assertTrue("$r is to be seen", light(r) < 25)
        assertTrue(light(wifiAt) > 230); assertTrue(asked[1].take(300), asked[1].contains("data:image/jpeg;base64,") || asked[1].contains("image_url")); assertFalse("the password was read", asked.any { it.contains("hunter2") })
    }
    @Test(timeout = 60000) fun `a screen that shows nothing to an app is the person's, and there is no picture of it`() {
        s.camera = { fail("a picture was taken"); null }; answers = listOf("stop Nothing here."); Phone.now = emptyList(); s.desk.start("x", AiAccount("http://127.0.0.1:${server.address.port}/v1", "script", "x"))
        val e = System.currentTimeMillis() + 20000; while (shown.lastOrNull()?.phase != Phase.SYSTEM && System.currentTimeMillis() < e) { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(10)); Thread.sleep(3) }
        assertEquals(Phase.SYSTEM, shown.lastOrNull()?.phase); assertTrue(words(), words().contains("only you see and press")); assertTrue("$asked", asked.isEmpty()); until("the end") { end != null }; assertEquals("Nothing here.", end!!.say); assertFalse(asked[0].contains("image_url"))
    }
    @Test(timeout = 60000) fun `a question of the system is left to the person`() {
        s.desk.prefs.answers = false; pkg = "com.google.android.permissioncontroller"; job("x", "done Kim | Done."); until("the wait") { shown.lastOrNull()?.phase == Phase.SYSTEM }; repeat(60) { turn() }; assertTrue(taps.isEmpty()); assertTrue(asked.isEmpty()); picture("box-system"); pkg = "com.example.chat"; until("the end") { end != null }; assertTrue(end!!.done)
    }
    @Test(timeout = 60000) fun `a question of the system is answered when the person lets it`() {
        assertTrue("on from the start", s.desk.prefs.answers); s.desk.mode(Mode.AUTO); pkg = "com.google.android.permissioncontroller"; job("x", "on Wi-Fi\ndone Kim | Done."); until("the end") { end != null }; assertTrue(end!!.say, end!!.done); assertTrue(wifi); assertTrue(shown.none { it.phase == Phase.SYSTEM })
    }
    @Test(timeout = 60000) fun `auto is how it begins`() { s.getSharedPreferences("settings", 0).edit().clear().commit(); assertEquals(Mode.AUTO, Prefs(s).mode); assertFalse(Prefs(s).payAsk); assertTrue(Prefs(s).standby) }
    @Test(timeout = 60000) fun `an ear that Android closes says so once and does not hide the answers`() {
        shadowOf(s.application).grantPermissions(android.Manifest.permission.RECORD_AUDIO); Voice.own = android.content.ComponentName(s, "com.swoopdive.app.Ears")
        try {
            account(); answers = listOf("done Kim | A chat with Kim."); s.desk.open(); world(); val voice = s.desk.javaClass.getDeclaredField("voice").apply { isAccessible = true }.get(s.desk) as Voice; assertTrue("it listens", voice.listening)
            voice.stop(); s.desk.javaClass.getDeclaredMethod("deaf", Int::class.java).apply { isAccessible = true }.invoke(s.desk, 9); assertTrue(words(), words().contains("does not let me hear you"))
            s.desk.said("Who is this?"); until("the end") { end != null }; repeat(3) { turn() }; assertFalse("it tries again by itself", voice.listening); assertTrue(words(), words().contains("A chat with Kim.")); press("Speak"); assertTrue("asked for it, it tries again", voice.listening)
        } finally { Voice.own = null }
    }
    @Test(timeout = 60000) fun `a spoken order is carried out and answered aloud, a typed one in writing`() {
        account(); answers = listOf("done Kim | A chat with Kim.", "done Kim | The same."); s.desk.open(); world()
        ear.part("it is raining today"); ear.whole("it is raining today"); pass(3000); assertTrue("$asked", asked.isEmpty()); assertNull(end)
        ear.part("Hey SwoopDive what is"); pass(200); ear.whole("Hey SwoopDive, what is on my screen here?"); pass(2100); until("the end") { end != null }; repeat(3) { turn() }
        assertTrue(asked[0], asked[0].contains("The job: what is on my screen here?")); assertEquals(listOf("A chat with Kim."), aloud); end = null; s.desk.said("And now?"); until("the end") { end != null }; repeat(3) { turn() }; assertEquals("nothing more aloud", 1, aloud.size); assertTrue(asked[1], asked[1].contains("The person: what is on my screen here?"))
    }
    @Test(timeout = 60000) fun `a spoken stop ends the job at once and freezes the hands before that`() {
        s.desk.mode(Mode.AUTO); job("x", "wait 400\nwait 20000\non Wi-Fi"); until("work") { shown.any { it.now == "Waiting" } }; val n = taps.size
        ear.part("stop"); val t = System.currentTimeMillis(); pass(400); until("the end", 2000) { end != null }; assertTrue(end!!.stopped); assertTrue(System.currentTimeMillis() - t < 1500); assertEquals(n, taps.size); assertFalse(wifi)
    }
    @Test(timeout = 60000) fun `settings, memory and skills by words, without the AI`() {
        account(); s.desk.open(); s.desk.said("Speak slower"); assertTrue(s.desk.prefs.rate < 1f); s.desk.said("Your name is Minu"); assertEquals("Minu", s.desk.prefs.name); s.desk.said("ask first"); assertEquals(Mode.ASK, s.desk.prefs.mode)
        s.desk.said("Remember that my sister is called Kim"); turn(); assertTrue(words(), words().contains("I will remember: my sister is called Kim")); s.desk.said("Make a skill called Weekly report: open Sheets, copy the numbers"); s.desk.said("What time is it?"); turn(); assertTrue(words(), words().contains(":")); assertTrue(asked.isEmpty()); picture("box-answers")
        answers = listOf("skill Weekly report\nremember I eat at six\nown speech = off", "done | ok"); world(); s.desk.said("Call my sister"); until("the end") { end != null }
        assertTrue(asked[0], asked[0].contains("- my sister is called Kim") && asked[0].contains("Weekly report")); assertTrue(asked[1], asked[1].contains("copy the numbers") && asked[1].contains("Done: speech is off")); assertEquals("off", s.desk.prefs.speech); assertEquals(2, Store.of(s).memory.facts.size)
    }
    @Test(timeout = 60000) fun `the page asks for the name, then for a yes, then one thing at a time`() {
        val a = Robolectric.buildActivity(com.swoopdive.app.MainActivity::class.java).setup(); val root = a.get().window.decorView
        fun has(t: String): Boolean { return find(root) { it is TextView && it.text.toString().contains(t) } != null }
        fun tap(t: String) { val v = find(root) { it is TextView && it.text.toString() == t && it.isClickable }; assertNotNull("no $t", v); v!!.performClick(); shadowOf(Looper.getMainLooper()).idle() }
        assertTrue(has("What do you want to call me?")); assertFalse("nothing else is asked for", has("I agree") || has("Your AI")); (find(root) { it is android.widget.EditText } as TextView).text = "Minu"; tap("Go on"); assertEquals("Minu", s.desk.prefs.name)
        assertTrue(has("Android's accessibility service")); tap("I agree"); assertTrue(has("Now the AI that thinks for me")); assertFalse(has("Skills")); account(); s.desk.prefs.askedMic = true; a.pause().resume(); assertTrue(has("Ready. What shall I do?") && has("Skills") && has("What I remember") && has("Sessions")); a.pause().stop(); assertTrue("who leaves finds the box", words().contains("Ask first"))
    }
    @Test(timeout = 60000) fun `the box makes room for the pointer`() {
        s.desk.open(); turn(); val p = box().layoutParams as WindowManager.LayoutParams; val b = s.desk.javaClass.getDeclaredField("box").apply { isAccessible = true }.get(s.desk) as Floating; repeat(5) { turn() }
        val was = p.y; val x = p.x + 100f; val y = p.y + 60f; val t = Thread { b.leave(listOf(x to y)) }; t.start(); while (t.isAlive) turn(); assertNotEquals("it stayed over the place", was, (box().layoutParams as WindowManager.LayoutParams).y)
    }
}
