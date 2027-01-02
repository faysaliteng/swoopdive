package com.swoopdive.app.web

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.MutableContextWrapper
import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.swoopdive.app.MainActivity
import com.swoopdive.app.R
import com.swoopdive.app.core.Demo
import com.swoopdive.app.core.WebScript
import com.swoopdive.app.phone.Bar
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.phone.Glass
import com.swoopdive.app.phone.Notice
import com.swoopdive.app.phone.PlayGround
import com.swoopdive.app.phone.Prefs
import com.swoopdive.app.phone.Sheets

/** The browser SwoopDive works in, and where one talks to it. Everything in it is in a [Room], which stays when Android takes this window away and makes it anew: a job goes on then. */
class Browser : Activity() {
    private var room: Room? = null
    override fun onCreate(b: Bundle?) {
        super.onCreate(b); window.setDecorFitsSystemWindows(false)
        if (!Prefs(this).agreed) return first() // nothing works before the person has said yes
        @Suppress("DEPRECATION") val old = lastNonConfigurationInstance as? Room
        val r = (old ?: Room(this)).also { it.context.baseContext = this; room = it }
        setContentView(r.root); if (old == null) { Desk.come(r.desk); r.desk.open() }
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
        if (b == null) order(intent)
    }
    /** This window goes, and the app's own page is there. */
    private fun first() { finish(); startActivity(Intent(this, MainActivity::class.java)) }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); order(i) }
    private fun order(i: Intent) { val t = i.getStringExtra(ORDER) ?: return; i.removeExtra(ORDER); room?.desk?.start(t) }
    @Deprecated("For Android 11 and 12") @SuppressLint("GestureBackNavigation") override fun onBackPressed() = back()
    private fun back() { val r = room ?: return finish(); if (!r.back()) { if (r.desk.working) moveTaskToBack(true) else finish() } }
    override fun onStart() { super.onStart(); if (room != null && !Prefs(this).agreed) return first(); room?.here() } // the yes may have been taken back meanwhile
    override fun onStop() { super.onStop(); if (!isChangingConfigurations) room?.away() }
    @Deprecated("It does what is needed here, and nothing else does") override fun onRetainNonConfigurationInstance(): Any? = room?.also { (it.root.parent as? ViewGroup)?.removeView(it.root) }
    override fun onDestroy() { super.onDestroy(); if (!isChangingConfigurations) room?.let { Desk.gone(it.desk); it.close() } }

    companion object { const val ORDER = "order" }
}

/** The address above, the page, SwoopDive's bar over its lower edge, and the pointer over everything. Used on the main thread, but for what is marked. */
@SuppressLint("SetJavaScriptEnabled", "ClickableViewAccessibility", "ViewConstructor")
class Room(a: Activity) : Sheets {
    /** The window it is in now. What is opened out of it comes into the same pile of windows: else Android may only bring that pile to the front, and nothing would open. */
    val context: MutableContextWrapper = object : MutableContextWrapper(a) { override fun startActivity(i: Intent) { if (baseContext is Activity) i.removeFlags(Intent.FLAG_ACTIVITY_NEW_TASK); super.startActivity(i) } }
    private val main = Handler(Looper.getMainLooper())
    private fun dp(v: Float) = Glass.dp(context, v)
    /** The shared reader of pages and the actions on them, as they stand in the folder phones. */
    val js: WebScript by lazy { WebScript(file("page.js"), file("act.js")) }
    private fun file(f: String) = context.assets.open(f).bufferedReader().use { it.readText() }

    val root = FrameLayout(context).apply { background = Glass.Pane(0f, true); clipToPadding = false }
    private val hold = FrameLayout(context); private val empty = TextView(context).apply { setText(R.string.open_box_text); textSize = 16f; setTextColor(Glass.SOFT); gravity = Gravity.CENTER; setPadding(dp(28f), 0, dp(28f), 0) }
    private val address: EditText = EditText(context).apply {
        setHint(R.string.address_web); setHintTextColor(Glass.SOFT); setTextColor(Glass.INK); textSize = 14.5f; background = Glass.field(context); setPadding(dp(12f), dp(7f), dp(12f), dp(7f)); maxLines = 1; isSingleLine = true
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI; imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_EXTRACT_UI
        setOnFocusChangeListener { _, _ -> rests() }; setOnEditorActionListener { _, _, _ -> typed(); true }
    }
    private fun icon(pic: Int, name: Int, f: () -> Unit) = ImageView(context).apply { setImageResource(pic); contentDescription = context.getString(name); scaleType = ImageView.ScaleType.CENTER_INSIDE; isClickable = true; isFocusable = true; setPadding(dp(8f), dp(8f), dp(8f), dp(8f)); setOnClickListener { f() } }
    private val top: LinearLayout = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(dp(4f), 0, dp(4f), 0); addView(icon(R.drawable.ic_back, R.string.back_web) { back() }, LinearLayout.LayoutParams(dp(44f), dp(44f)))
        addView(address, LinearLayout.LayoutParams(0, -2, 1f)); addView(icon(R.drawable.ic_logo, R.string.app_name) { desk.open() }, LinearLayout.LayoutParams(dp(44f), dp(44f)))
    }

    lateinit var bar: Bar
    @Volatile var web: Web = fresh(); private set
    val desk: Desk
    private var keys = 0; private var hidden = false; private var busy = false

    init {
        desk = Desk(PlayGround(this))
        hold.addView(empty, FrameLayout.LayoutParams(-1, -1)); root.addView(top, FrameLayout.LayoutParams(-1, dp(TOP)))
        root.addView(hold, FrameLayout.LayoutParams(-1, -1).apply { topMargin = dp(TOP) })
        root.addView(bar.view, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply { leftMargin = dp(6f); rightMargin = dp(6f); topMargin = dp(TOP); bottomMargin = dp(4f) })
        bar.view.addOnLayoutChangeListener { _, _, a1, _, b1, _, a2, _, b2 -> if (b1 - a1 != b2 - a2) root.post { fit() } }
        root.setOnApplyWindowInsetsListener { _, i ->
            val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()); root.setPadding(b.left, b.top, b.right, b.bottom)
            keys = (i.getInsets(WindowInsets.Type.ime()).bottom - b.bottom).coerceAtLeast(0); fit(); WindowInsets.CONSUMED
        }
    }
    /** Where the bar lies above the keyboard, and how far down the page goes. While a job runs the page keeps its size, whatever the bar says: nothing on it is to move under the finger. */
    private fun fit() {
        val up = if (hidden) 0 else keys; val b = bar.view.layoutParams as FrameLayout.LayoutParams; if (b.bottomMargin != up + dp(4f)) { b.bottomMargin = up + dp(4f); bar.view.layoutParams = b }
        val low = (if (!bar.shown) 0 else if (busy) dp(REST) else bar.view.height + dp(8f)) + if (web.hasFocus()) up else 0
        val h = hold.layoutParams as FrameLayout.LayoutParams; if (h.bottomMargin != low) { h.bottomMargin = low; hold.layoutParams = h }
    }

    // --- The page

    /** Whose page is open; null: none is. From the browser itself, for a page can say of itself what it likes. */
    @Volatile var host: String? = null; private set
    /** Why the last page did not open; null: it did, or is on its way. */
    @Volatile var failed: String? = null; private set
    /** Since when a new page is on its way; 0: none is. */
    @Volatile var goes = 0L; private set
    private var broke = 0L

    private fun fresh(): Web = Web(context).apply {
        settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; useWideViewPort = true; loadWithOverviewMode = true; builtInZoomControls = true; displayZoomControls = false
            allowFileAccess = false; allowContentAccess = false; mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW; setGeolocationEnabled(false); setSupportMultipleWindows(false)
            userAgentString = "$userAgentString SwoopDive/1.0" // it does not pass itself off as another browser
        }
        setDownloadListener { _, _, _, _, _ -> goes = 0; bar.note(context.getString(R.string.no_downloads)) }; webViewClient = client; visibility = View.INVISIBLE; touched = { finger(it) }; hold.addView(this, 0, FrameLayout.LayoutParams(-1, -1))
    }
    private fun at(u: String?) { host = u?.takeIf { it != "about:blank" }?.let { Uri.parse(it).encodedAuthority?.substringAfterLast('@')?.lowercase() ?: "" }; if (host == null) return; if (!address.hasFocus()) address.setText(u!!.removePrefix("https://").removeSuffix("/")); web.visibility = View.VISIBLE; empty.visibility = View.GONE }
    fun open(a: Address) { val u = a.url ?: return; failed = null; goes = SystemClock.uptimeMillis(); web.loadUrl(u) }
    /** The demo's own page, and what one can say to it. */
    private fun demo() { open(Address.read(Demo.URL)); bar.note(context.getString(R.string.demo_hello)) }
    fun back(): Boolean { if (bar.writes) { bar.away(); return true }; if (!web.canGoBack()) return false; failed = null; web.goBack(); return true }
    private fun typed() {
        val a = Address.read(address.text.toString()); (context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(address.windowToken, 0); address.clearFocus()
        if (a.url != null) open(a) else bar.note(context.getString(R.string.no_address))
    }

    private val client: WebViewClient get() = object : WebViewClient() {
        // Called from a thread of the browser.
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? { if (r.isForMainFrame) { goes = SystemClock.uptimeMillis(); failed = null }; return if (r.url.host == Demo.HOST) page(r.url.path) else null }
        /** The page of the demo comes out of the app. Nothing is fetched for it. */
        private fun page(p: String?) = if (p == "/") WebResourceResponse("text/html", "utf-8", context.assets.open("demo.html")) else WebResourceResponse("text/plain", "utf-8", 404, "Not here", emptyMap(), "".byteInputStream())
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            if (!r.isForMainFrame) return r.url.scheme !in setOf("http", "https", "about", "data", "blob")
            val a = Address.read(r.url.toString()); if (a.url == null) { goes = 0; bar.note(context.getString(if (r.url.scheme == "https" || r.url.scheme == "http") R.string.not_this_address else R.string.no_apps, r.url.scheme)); return true }
            if (r.url.scheme == "http" && a.url.startsWith("https:")) { open(a); return true }; return false
        }
        override fun onPageStarted(v: WebView, u: String, i: Bitmap?) { at(u) }
        override fun doUpdateVisitedHistory(v: WebView, u: String, again: Boolean) { at(u) }
        override fun onPageCommitVisible(v: WebView, u: String) { at(u); goes = 0 }
        override fun onPageFinished(v: WebView, u: String) { at(u); goes = 0 }
        override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) { failed = e.description.toString(); goes = 0; at(r.url.toString()) } }
        @SuppressLint("WebViewClientOnReceivedSslError") override fun onReceivedSslError(v: WebView, h: SslErrorHandler, e: SslError) { h.cancel(); if (goes > 0) { failed = "its certificate is not valid"; goes = 0; at(e.url) } }
        /** The engine broke down under a page. That page is opened once more, and the app lives on. */
        override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
            val u = v.url; hold.removeView(v); v.destroy(); if (v !== web) return true; web = fresh(); val now = SystemClock.uptimeMillis(); val again = now - broke > 20_000; broke = now
            if (u != null) { at(u); if (again) open(Address.read(u)) else { failed = "the browser breaks down on it"; goes = 0 } }; return true
        }
    }

    // --- The job and the person

    /** A job begins, or is over. */
    fun works(on: Boolean) { busy = on; fit(); if (on) main.post { if (!seen) away() } } // one that begins while nobody sees this window waits for them
    fun keyboard(away: Boolean) { hidden = away && !writes; if (hidden) web.keyboardAway(); fit() }
    private val writes: Boolean get() = bar.writes || address.hasFocus()
    private var touches = false
    private val again = Runnable { touches = false; rests() }
    /** Where the person's finger is, SwoopDive's is not. It goes on a moment after. */
    private fun finger(on: Boolean) { main.removeCallbacks(again); if (on) { touches = true; rests() } else main.postDelayed(again, 1500) }
    /** The hands rest while the person writes here or has their finger on the page. */
    fun rests(): Unit = desk.writing(writes || touches)

    private var left = false; private var seen = false
    /** The person looks at something else: then nothing goes on here unseen, and nothing is heard. */
    fun away() { seen = false; if (desk.working && !desk.paused) { left = true; desk.pause(true); Notice.show(context, true) }; desk.screen(false); web.onPause() }
    fun here() { seen = true; web.onResume(); desk.screen(true); bar.anew(); val p = Prefs(context); if (p.demo && !p.ready && host == null) demo(); if (left) { left = false; if (desk.working) { Notice.show(context); desk.pause(false) } } }
    fun close() { main.removeCallbacks(again); hold.removeView(web); web.destroy() }

    override fun put(v: View) { v.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO; root.addView(v, FrameLayout.LayoutParams(-1, -1)) }
    override fun take(v: View) = root.removeView(v)

    private companion object { const val TOP = 48f; /** So tall is the bar when it has nothing to say. */ const val REST = 180f }
}
