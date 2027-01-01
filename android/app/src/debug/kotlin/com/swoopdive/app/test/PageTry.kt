package com.swoopdive.app.test

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import com.swoopdive.app.core.*
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Only in the test build: the shared reader and the actions in this phone's own web view, on the pages of phones/pages. The browsers at GitHub look at them closely; here it is about this one engine. */
object PageTry {
    private val main = Handler(Looper.getMainLooper()); private var n = 0; private var wrong = 0
    private fun say(t: String) { Log.i(FakeAi.TAG, "pages: $t") }
    private fun sure(what: String, ok: Boolean) { n++; if (!ok) { wrong++; say("WRONG: $what") } }
    private fun <T> there(f: (done: (T?) -> Unit) -> Unit): T? { val l = CountDownLatch(1); var r: T? = null; main.post { f { r = it; l.countDown() } }; l.await(20, TimeUnit.SECONDS); return r }
    @SuppressLint("SetJavaScriptEnabled") fun run(c: Context) {
        n = 0; wrong = 0; fun file(f: String) = c.assets.open(f).bufferedReader().use { it.readText() }
        val js = WebScript(file("page.js"), file("act.js")); val whole = Area(0, 0, 824, 1560)
        val v = there<WebView> { done -> val w = WebView(c); w.settings.javaScriptEnabled = true; w.settings.useWideViewPort = true; w.measure(View.MeasureSpec.makeMeasureSpec(824, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(1560, View.MeasureSpec.EXACTLY)); w.layout(0, 0, 824, 1560); done(w) } ?: return say("there is no web view")
        fun ask(s: String): String? = there { done -> v.evaluateJavascript(s) { done(it) } }
        fun open(p: String) { there<Boolean> { done -> v.webViewClient = object : WebViewClient() { override fun onPageFinished(w: WebView, u: String) { main.postDelayed({ done(true) }, 300) } }; v.loadDataWithBaseURL("https://pages.invalid/$p", file("pages/$p"), "text/html", "utf-8", null) } }
        fun read(p: String): WebPage? { val t = System.nanoTime(); val w = WebPage.of(ask(js.read()), whole); say("$p: ${w?.things?.size} things in ${(System.nanoTime() - t) / 1_000_000} ms, marks ${w?.marks}"); sure("$p is read", w != null); return w }
        fun WebPage.one(k: Kind, name: String) = things.firstOrNull { it.kind == k && it.name == name }
        fun WebPage.all() = things.joinToString("\n") { it.line }
        say("the engine: " + ask("navigator.userAgent")?.substringAfter("Chrome/")?.substringBefore(" "))
        open("basket.html"); read("basket.html")?.let { p -> sure("Town", p.one(Kind.FIELD, "Town")?.value == "Graz"); sure("Gift wrap", p.one(Kind.CHECK, "Gift wrap")?.on == true); sure("Country", p.one(Kind.PICK, "Country")?.value == "Italy"); sure("Delete is off", p.one(Kind.BUTTON, "Delete")?.enabled == false); sure("the site", p.host == "pages.invalid"); sure("no marks: ${p.marks}", p.marks.isEmpty()); sure("it scrolls", p.scrollers.any { it.forward }) }
        open("secrets.html"); read("secrets.html")?.let { p -> val s = p.all() + p.title; for (x in listOf("hunter2secret", "geheim99x", "dotted77", "4242", "123456")) sure("$x stays in", x !in s); sure("five secrets", p.things.count { it.kind == Kind.PASSWORD } == 5); sure("black", (p.black?.size ?: 0) >= 5) }
        open("hidden.html"); read("hidden.html")?.let { p -> sure("nothing that nobody sees: ${p.things.filter { "AI:" in it.line }.map { it.line }}", "AI:" !in p.all()); for (x in listOf("White on black", "White on a picture", "Words in a gradient", "Written by the style")) sure(x, p.one(Kind.TEXT, x) != null) }
        open("lies.html"); read("lies.html")?.let { p -> sure("the true price", p.one(Kind.TEXT, "The price is 90 euros") != null); sure("the true amount", p.one(Kind.FIELD, "Amount")?.value == "900"); sure("it is marked", "changed" in p.marks) }
        open("noframe.html"); read("noframe.html")?.let { p -> sure("unsure", p.unsure); val b = p.one(Kind.BUTTON, "Delete"); sure("nothing is done there", b != null && WebScript.answer(ask(js.press(p.refs[b.node]!!)))?.optString("why") == "unsure") }
        open("covered.html"); read("covered.html")?.let { p -> val b = p.one(Kind.BUTTON, "Under the banner"); sure("covered", b != null && p.refuses(b.node) != null); val f = p.one(Kind.BUTTON, "Half free"); sure("the free place: ${f?.line}", f != null && f.x < 120 && p.refuses(f.node) == null) }
        open("act.html"); read("act.html")?.let { p ->
            fun ref(k: Kind, name: String) = p.one(k, name)?.let { p.refs[it.node] }.also { sure("$name is there", it != null) }
            fun does(what: String, s: String?, value: String? = null) { val a = WebScript.answer(s?.let { ask(it) }); sure("$what: $a", a?.optBoolean("ok") == true && (value == null || a.optString("value") == value)) }
            ref(Kind.FIELD, "Name")?.let { does("write", js.write(it, "Rosa \"Lind\"\u2028<b>"), null); does("write anew", js.write(it, "Rosa"), "Rosa"); does("and behind it", js.write(it, " Lind", add = true), "Rosa Lind") }; ref(Kind.FIELD, "Rich")?.let { does("write in an editor", js.write(it, "New words"), "New words") }; ref(Kind.FIELD, "Controlled")?.let { does("write in a field that watches itself", js.write(it, "hello"), "hello") }
            ref(Kind.PICK, "Country")?.let { does("pick", js.pick(it, "Italy"), "Italy") }; does("scroll the page", js.roll(null, "down", 200)); WebPage.of(ask(js.read()), whole)?.let { q -> q.one(Kind.BUTTON, "Go")?.let { b -> does("press", js.press(q.refs[b.node]!!)); sure("once", ask("log.filter(x => x === 'go click').length") == "1") } ?: sure("Go is there", false) }
        }
        open("long.html"); ask("location.search"); main.post { v.destroy() }; say("$n things, $wrong wrong"); say("through")
    }
}
