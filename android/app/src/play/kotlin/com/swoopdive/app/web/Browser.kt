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
import android.webkit.WebChromeClient
import android.webkit.JsResult
import android.webkit.JsPromptResult
import android.webkit.PermissionRequest
import android.webkit.GeolocationPermissions
import android.webkit.ValueCallback
import android.content.ActivityNotFoundException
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

    @Deprecated("It does what is needed here, without a library") override fun onActivityResult(code: Int, result: Int, i: Intent?) { @Suppress("DEPRECATION") super.onActivityResult(code, result, i); if (code == FILE) room?.chosen(result == RESULT_OK, i) }

    companion object { const val ORDER = "order"; const val FILE = 7 }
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
    /** Where the page and what asks over it lie. It takes the cursor when one of them goes: else Android gives it to the address above, and that looks as if the person were writing there. */
    private val hold = FrameLayout(context).apply { isFocusableInTouchMode = true; defaultFocusHighlightEnabled = false }
    private fun gone(v: View) { if (v.hasFocus()) hold.requestFocus() }
    private val empty = TextView(context).apply { setText(R.string.open_box_text); textSize = 16f; setTextColor(Glass.SOFT); gravity = Gravity.CENTER; setPadding(dp(28f), 0, dp(28f), 0) }
    private val address: EditText = EditText(context).apply {
        setHint(R.string.address_web); setHintTextColor(Glass.SOFT); setTextColor(Glass.INK); textSize = 14.5f; background = Glass.field(context); setPadding(dp(12f), dp(7f), dp(12f), dp(7f)); maxLines = 1; isSingleLine = true
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI; imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_EXTRACT_UI
        setOnFocusChangeListener { _, _ -> rests() }; setOnEditorActionListener { _, _, _ -> typed(); true }
    }
    private fun icon(pic: Int, name: Int, f: () -> Unit) = ImageView(context).apply { setImageResource(pic); contentDescription = context.getString(name); scaleType = ImageView.ScaleType.CENTER_INSIDE; isClickable = true; isFocusable = true; setPadding(dp(8f), dp(8f), dp(8f), dp(8f)); setOnClickListener { f() } }
    /** How many pages are open; a press shows them. */
    private val count: TextView = TextView(context).apply { textSize = 14f; setTextColor(Glass.INK); gravity = Gravity.CENTER; minWidth = dp(40f); isClickable = true; isFocusable = true; text = "1"; setOnClickListener { piles() } }
    private val top: LinearLayout = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL; setPadding(dp(4f), 0, dp(4f), 0); addView(icon(R.drawable.ic_back, R.string.back_web) { back() }, LinearLayout.LayoutParams(dp(44f), dp(44f)))
        addView(address, LinearLayout.LayoutParams(0, -2, 1f)); addView(count, LinearLayout.LayoutParams(-2, dp(44f))); addView(icon(R.drawable.ic_logo, R.string.app_name) { desk.open() }, LinearLayout.LayoutParams(dp(44f), dp(44f)))
    }

    lateinit var bar: Bar
    /** A page that is open, with what the browser itself knows of it. [opener]: the one whose link opened it; back out of it leads there. */
    inner class Tab(val opener: Tab? = null) {
        /** Whose page is open; null: none is. From the browser itself, for a page can say of itself what it likes. */
        @Volatile var host: String? = null
        /** Why the last page did not open; null: it did, or is on its way. */
        @Volatile var failed: String? = null
        /** Since when a new page is on its way; 0: none is. */
        @Volatile var goes = 0L
        internal var broke = 0L; /** What is open, for the time after a breakdown. */ internal var url: String? = null; /** Its engine is gone; this is opened again as soon as somebody looks. */ internal var later: String? = null; internal var asked = 0
        @Volatile var web: Web = fresh(this); internal set
        val name get() = web.title?.takeIf { it.isNotBlank() && it != url } ?: host ?: context.getString(R.string.new_tab)
    }
    /** Everything about the tabs on the main thread, but for [front]. */
    val tabs = ArrayList<Tab>()
    @Volatile var front: Tab = Tab().also { tabs += it }; private set
    val web: Web get() = front.web; val host get() = front.host; val failed get() = front.failed; val goes get() = front.goes
    val desk: Desk
    private var keys = 0; private var hidden = false; private var busy = false

    init {
        live = this; desk = Desk(PlayGround(this))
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

    private fun fresh(t: Tab): Web = Web(context).apply {
        settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; useWideViewPort = true; loadWithOverviewMode = true; builtInZoomControls = true; displayZoomControls = false
            allowFileAccess = false; allowContentAccess = false; mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW; setGeolocationEnabled(true); setSupportMultipleWindows(true) // where one is, is refused below, and the person hears of it
            userAgentString = "$userAgentString SwoopDive/1.0" // it does not pass itself off as another browser
        }
        setDownloadListener { u, b, says, type, size -> t.goes = 0; load(t, u, b, says, type, size) }; webViewClient = client(t); webChromeClient = chrome(t); visibility = View.INVISIBLE; touched = { finger(it) }; hold.addView(this, 0, FrameLayout.LayoutParams(-1, -1))
    }
    private fun at(t: Tab, u: String?) { if (u?.startsWith("chrome:") == true) return; t.url = u?.takeIf { it != "about:blank" }; t.host = t.url?.let { Uri.parse(it).encodedAuthority?.substringAfterLast('@')?.lowercase() ?: "" }; if (t === front) looks() }
    /** What stands around the page goes by the tab in front. */
    private fun looks() {
        val u = front.url; if (!address.hasFocus()) address.setText(if (host == null) "" else u.orEmpty().removePrefix("https://").removeSuffix("/"))
        for (t in tabs) if (t !== front) gone(t.web)
        for (t in tabs) t.web.visibility = if (t !== front) View.GONE else if (host == null) View.INVISIBLE else View.VISIBLE; empty.visibility = if (host == null) View.VISIBLE else View.GONE
        count.text = tabs.size.toString(); count.contentDescription = context.getString(R.string.tabs_open, tabs.size)
    }
    fun open(a: Address, t: Tab = front) { val u = a.url ?: return; t.failed = null; t.goes = SystemClock.uptimeMillis(); t.asked = 0; if (t === front) news = ""; t.web.loadUrl(u) }

    // --- The tabs

    fun show(t: Tab) { if (t !in tabs) return; if (t !== front) { drop(false); front.web.onPause(); front = t; if (seen) t.web.onResume() }; t.later?.let { t.later = null; open(Address.read(it), t) }; looks(); fit() }
    /** One more, if there is room: each of them costs the phone memory. */
    fun more(opener: Tab? = null): Tab? { if (tabs.size >= MOST) { tell(context.getString(R.string.tabs_full, MOST)); return null }; return Tab(opener).also { tabs += it; show(it) } }
    fun shut(t: Tab) { val i = tabs.indexOf(t); if (i < 0) return; if (t === front) { drop(false); if (tabs.size == 1) tabs += Tab(); tabs -= t; show(t.opener?.takeIf { it in tabs } ?: tabs[minOf(i, tabs.size - 1)]) } else tabs -= t; gone(t.web); hold.removeView(t.web); t.web.destroy(); looks() }
    private fun piles() {
        lateinit var d: android.app.AlertDialog; val l = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(14f), dp(8f), dp(8f), 0) }
        for (t in tabs.toList()) l.addView(LinearLayout(context).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(TextView(context).apply { text = t.name; textSize = 15.5f; maxLines = 2; setTextColor(if (t === front) Glass.SEA else Glass.INK); isClickable = true; isFocusable = true; setPadding(dp(8f), dp(12f), dp(8f), dp(12f)); setOnClickListener { d.dismiss(); show(t) } }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(icon(R.drawable.ic_close, R.string.tab_shut) { d.dismiss(); shut(t) }.apply { contentDescription = "${context.getString(R.string.tab_shut)}: ${t.name}" }, LinearLayout.LayoutParams(dp(44f), dp(44f)))
        })
        d = android.app.AlertDialog.Builder(context.baseContext).setTitle(R.string.tabs).setView(android.widget.ScrollView(context).apply { addView(l) }).setPositiveButton(R.string.new_tab) { _, _ -> more() }.setNegativeButton(R.string.cancel, null).show()
    }
    /** The demo's own page, and what one can say to it. */
    private fun demo() { open(Address.read(Demo.URL)); bar.note(context.getString(R.string.demo_hello)) }
    /** The page before; out of the first page of a tab that a link opened, the page with that link. */
    fun back(): Boolean { if (bar.writes) { bar.away(); return true }; if (card != null) { drop(false); return true }; if (!web.canGoBack()) { if (tabs.size < 2) return false; shut(front); return true }; front.failed = null; web.goBack(); return true }
    private fun typed() {
        val a = Address.read(address.text.toString()); (context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(address.windowToken, 0); address.clearFocus()
        if (a.url != null) open(a) else bar.note(context.getString(R.string.no_address))
    }

    private fun client(t: Tab): WebViewClient = object : WebViewClient() {
        // Called from a thread of the browser.
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? { if (r.url.host == Demo.HOST) { if (r.isForMainFrame) t.goes = SystemClock.uptimeMillis(); return page(r.url.path) }
            if (!r.isForMainFrame) return null; t.goes = SystemClock.uptimeMillis(); t.failed = null
            // A form that is sent, and the first page of a new window, do not come by the door below. Here no address into the person's own network gets through either.
            if (Address.read(r.url.toString()).url == null) { t.failed = "SwoopDive does not go there"; t.goes = 0; main.post { tell(context.getString(R.string.not_this_address)) }; return WebResourceResponse("text/plain", "utf-8", 403, "Not opened", emptyMap(), "".byteInputStream()) }
            return null
        }
        /** The page of the demo comes out of the app. Nothing is fetched for it. */
        private fun page(p: String?) = if (p == "/") WebResourceResponse("text/html", "utf-8", context.assets.open("demo.html")) else WebResourceResponse("text/plain", "utf-8", 404, "Not here", emptyMap(), "".byteInputStream())
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            if (!r.isForMainFrame) return r.url.scheme !in setOf("http", "https", "about", "data", "blob")
            val a = Address.read(r.url.toString()); if (a.url == null) { t.goes = 0; if (r.url.scheme == "https" || r.url.scheme == "http") tell(context.getString(R.string.not_this_address)) else leave(t, r); return true }
            if (r.url.scheme == "http" && a.url.startsWith("https:")) { open(a, t); return true }; return false
        }
        override fun onPageStarted(v: WebView, u: String, i: Bitmap?) { t.asked = 0; if (t === front && card?.page == true) drop(false); at(t, u) }
        override fun doUpdateVisitedHistory(v: WebView, u: String, again: Boolean) { at(t, u) }
        override fun onPageCommitVisible(v: WebView, u: String) { at(t, u); t.goes = 0 }
        override fun onPageFinished(v: WebView, u: String) { at(t, u); if (t.host != null || t.opener == null) t.goes = 0 } // a new window is often empty for a moment
        override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) { t.failed = e.description.toString(); t.goes = 0; at(t, r.url.toString()) } }
        @SuppressLint("WebViewClientOnReceivedSslError") override fun onReceivedSslError(v: WebView, h: SslErrorHandler, e: SslError) { h.cancel(); if (t.goes > 0) { t.failed = "its certificate is not valid"; t.goes = 0; at(t, e.url) } }
        /** The engine broke down under a page. That page is opened once more, and the app lives on. */
        override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
            val u = t.url; gone(v); hold.removeView(v); v.destroy(); if (v !== t.web || t !in tabs) return true; if (t === front) drop(false); t.web = fresh(t); val now = SystemClock.uptimeMillis(); val again = now - t.broke > 20_000; t.broke = now
            if (u != null) { at(t, u); if (!again) { t.failed = "the browser breaks down on it"; t.goes = 0 } else if (t === front) open(Address.read(u), t) else t.later = u }; return true
        }
    }

    private fun chrome(t: Tab): WebChromeClient = object : WebChromeClient() {
        override fun onCreateWindow(v: WebView, dialog: Boolean, gesture: Boolean, m: android.os.Message): Boolean { if (!gesture) return false; val n = more(t) ?: return false; n.goes = SystemClock.uptimeMillis(); if (desk.working) news = "This page opened beside the last one; back leads there."; (m.obj as WebView.WebViewTransport).webView = n.web; m.sendToTarget(); return true }
        override fun onCloseWindow(v: WebView) { if (t.opener != null) shut(t) }
        private fun asks(text: String, field: String?, yes: Int, no: Int?, r: JsResult): Boolean {
            // A page that asks without end is heard no more; and one that nobody looks at is not heard at all.
            if (t !== front || ++t.asked > 12) { r.cancel(); return true }
            put(Card(context, true, text.take(2000), field, context.getString(yes), no?.let { context.getString(it) }) { y, w -> if (!y) { t.goes = 0; r.cancel() } else if (r is JsPromptResult) r.confirm(w) else r.confirm() }); return true
        }
        private fun says(m: String?) = context.getString(R.string.page_says, t.host ?: "", m.orEmpty())
        override fun onJsAlert(v: WebView, u: String?, m: String?, r: JsResult) = asks(says(m), null, R.string.ok, null, r)
        override fun onJsConfirm(v: WebView, u: String?, m: String?, r: JsResult) = asks(says(m), null, R.string.ok, R.string.cancel, r)
        override fun onJsPrompt(v: WebView, u: String?, m: String?, d: String?, r: JsPromptResult) = asks(says(m), d.orEmpty(), R.string.ok, R.string.cancel, r)
        override fun onJsBeforeUnload(v: WebView, u: String?, m: String?, r: JsResult) = asks(context.getString(R.string.page_leave), null, R.string.page_leave_yes, R.string.page_leave_no, r)
        override fun onPermissionRequest(r: PermissionRequest) { r.deny(); if (r.resources.any { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE || it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }) tell(context.getString(R.string.no_senses)) }
        override fun onGeolocationPermissionsShowPrompt(o: String?, c: GeolocationPermissions.Callback) { c.invoke(o, false, false); tell(context.getString(R.string.no_senses)) }
        override fun onShowFileChooser(v: WebView, back: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            files?.onReceiveValue(null); files = back
            return try { @Suppress("DEPRECATION") (context.baseContext as Activity).startActivityForResult(p.createIntent().apply { if (p.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }, FILE); true } catch (_: ActivityNotFoundException) { files = null; false }
        }
    }

    // --- What only the person decides

    /** What the page waits for while the person chooses a file. */
    private var files: ValueCallback<Array<Uri>>? = null
    fun chosen(ok: Boolean, i: Intent?) {
        val f = files ?: return; files = null; val l = if (!ok || i == null) null else i.clipData?.let { c -> Array(c.itemCount) { c.getItemAt(it).uri } } ?: i.data?.let { arrayOf(it) }
        // Only what a picker gives: a file of this app itself never goes to a page.
        val good = l?.filter { it.scheme == "content" && it.authority?.startsWith(context.packageName) != true }?.toTypedArray()?.takeIf { it.isNotEmpty() }; f.onReceiveValue(good); news = if (good == null) "The person chose no file." else "The person chose ${good.size} file${if (good.size > 1) "s" else ""} for the page."
    }
    /** What stands over the page and waits for an answer. */
    @Volatile var card: Card? = null; private set
    private fun put(c: Card) { drop(false); card = c; hold.addView(c, FrameLayout.LayoutParams(-1, -1)) }
    /** [of]: the one that is meant; another one that has taken its place meanwhile is not answered. */
    fun drop(yes: Boolean, of: Card? = card) { val c = card ?: return; if (c !== of) return; card = null; gone(c); hold.removeView(c); c.answer(yes) }
    /** Something only the person allows. While a job runs the hands ask it like every other question, by the bar and aloud; else it stands over the page. */
    class Want(val text: String, val done: (Boolean) -> Unit)
    @Volatile var want: Want? = null; private set
    private fun wants(text: String, done: (Boolean) -> Unit) { want?.let { it.done(false) }; want = Want(text, done); if (!desk.busy) stands() }
    private fun stands() { val w = want ?: return; put(Card(context, false, w.text, null, context.getString(R.string.yes), context.getString(R.string.no)) { y, _ -> decide(w, y) }) }
    /** Away with the question over the page, without an answer: it is put in another way now. */
    fun lift() { val c = card ?: return; if (c.page) return; card = null; gone(c); hold.removeView(c) }
    /** On the main thread. */
    fun decide(w: Want, yes: Boolean) { if (want !== w) return; want = null; w.done(yes) }
    /** What happened beside the page, for the AI: it stands over each screen until another page is opened. */
    @Volatile var news = ""; @Volatile var refused = ""
    private fun tell(t: String, no: Boolean = true) { if (!desk.working) return bar.note(t); news = t; if (no) refused = t; if (!desk.busy) android.widget.Toast.makeText(context, t, android.widget.Toast.LENGTH_LONG).show() } // in the person's turn it is they who did it

    private fun load(t: Tab, u: String, browser: String?, says: String?, type: String?, size: Long) {
        if (t.host == null && t.opener != null) shut(t) // a window that was only opened for this
        val a = Address.read(u); if (a.url == null) return tell(context.getString(R.string.no_downloads))
        val n = Downloads.name(u, says, type); if (Downloads.program(n, type) || Downloads.program(Uri.parse(u).lastPathSegment.orEmpty(), type)) return tell(context.getString(R.string.no_programs, n))
        wants(context.getString(R.string.ask_save, "“$n”" + Downloads.size(size).let { if (it.isEmpty()) "" else " ($it)" }, a.host)) { y ->
            if (!y) tell(context.getString(R.string.not_saved, n)) else { tell(context.getString(R.string.saving, n), false); Downloads.save(context.applicationContext, a.url, n, type, browser) { good -> main.post { tell(context.getString(if (good) R.string.saved else R.string.save_failed, n), !good) } } }
        }
    }
    /** A link into another app. It opens only after the person's yes, and never one that a page follows by itself. */
    private fun leave(t: Tab, r: WebResourceRequest) {
        if (t.host == null && t.opener != null) shut(t)
        val s = r.url.scheme?.lowercase().orEmpty(); if (!r.hasGesture() || s in setOf("", "file", "content", "javascript", "data", "blob", "about", "filesystem", "chrome", "android-app")) return tell(context.getString(R.string.no_apps, s))
        val i = try { if (s == "intent") Intent.parseUri(r.url.toString(), Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, r.url) } catch (_: java.net.URISyntaxException) { return tell(context.getString(R.string.no_apps, s)) }
        val to = i.data?.scheme?.lowercase(); if (to in setOf("file", "content", "javascript") || i.`package` == context.packageName) return tell(context.getString(R.string.no_apps, s))
        val other = i.getStringExtra("browser_fallback_url")?.let { Address.read(it) }?.takeIf { it.url != null }
        // Only what any page may ask of any app: no part of an app by its name, and no right to read anything of this one.
        i.component = null; i.selector = null; i.flags = Intent.FLAG_ACTIVITY_NEW_TASK; i.addCategory(Intent.CATEGORY_BROWSABLE)
        val what = when (to ?: s) { "tel" -> R.string.ask_dial; "mailto" -> R.string.ask_mail; else -> R.string.ask_app }; val name = (i.data ?: r.url).let { if (what == R.string.ask_app) i.`package` ?: it.scheme else Uri.decode(it.schemeSpecificPart.substringBefore('?')) }
        wants(context.getString(what, name, t.host ?: "")) { y -> if (!y) tell(context.getString(R.string.not_left)) else try { context.baseContext.startActivity(i); news = "The other app was opened, with the person's yes." } catch (_: RuntimeException) { if (other != null) open(other, t) else tell(context.getString(R.string.no_such_app)) } }
    }
    // --- The job and the person

    /** A job begins, or is over. */
    fun works(on: Boolean) { busy = on; if (on) { news = ""; refused = "" }; if (on) lift() else if (want != null && card == null) stands(); fit(); if (on) main.post { if (!seen) away() } } // one that begins while nobody sees this window waits for them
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
    fun close() { if (live === this) live = null; main.removeCallbacks(again); drop(false); files?.onReceiveValue(null); files = null; for (t in tabs) { hold.removeView(t.web); t.web.destroy() } }

    override fun put(v: View) { v.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO; root.addView(v, FrameLayout.LayoutParams(-1, -1)) }
    override fun take(v: View) = root.removeView(v)

    companion object {
        private const val FILE = Browser.FILE
        /** The one that is there, for what is pressed on the app's own page. */
        @SuppressLint("StaticFieldLeak") private var live: Room? = null
        /** Everything that websites have left here: that one is signed in somewhere, what they keep, and the pages that are open. On the main thread. */
        fun clear(c: Context) { live?.let { r -> for (t in r.tabs.toList()) r.shut(t) }; android.webkit.CookieManager.getInstance().apply { removeAllCookies(null); flush() }; android.webkit.WebStorage.getInstance().deleteAllData(); Web(c).apply { clearCache(true); clearFormData(); clearHistory(); destroy() } }
        private const val TOP = 48f; /** So tall is the bar when it has nothing to say. */ private const val REST = 180f; /** So many pages at once. */ const val MOST = 8
    }
}
