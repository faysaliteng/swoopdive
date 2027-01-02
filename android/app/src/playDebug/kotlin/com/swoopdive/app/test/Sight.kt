package com.swoopdive.app.test

import android.app.Activity
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.phone.PlayGround
import com.swoopdive.app.web.Room
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

/** What stands in the browser, for the tests of the version for Google Play. It asks the page and the views themselves, not SwoopDive's own reader. */
object Sight {
    private fun <T> hidden(of: Any, name: String): T { @Suppress("UNCHECKED_CAST") return of.javaClass.getDeclaredField(name).apply { isAccessible = true }.get(of) as T }
    private fun room(): Room? = Desk.live?.let { hidden<PlayGround>(it, "g") }?.let { hidden<Room>(it, "r") }
    private fun at(v: View): Rect { val o = IntArray(2); v.getLocationOnScreen(o); return Rect(o[0], o[1], o[0] + v.width, o[1] + v.height) }

    /** Can the person see the button of this name, or does the bar lie over it, or is it out of the piece of the page that one sees? */
    fun where(name: String) { Thread { val r = room() ?: return@Thread
        val a = r.web.ask("(n=>{const e=[...document.querySelectorAll('button,a,input')].find(x=>x.textContent.trim()===n||[...x.labels||[]].some(l=>l.textContent.trim()===n));if(!e)return null;const r=e.getBoundingClientRect(),v=visualViewport;return JSON.stringify([r.left-v.offsetLeft,r.top-v.offsetTop,r.right-v.offsetLeft,r.bottom-v.offsetTop,v.width])})(${JSONObject.quote(name)})")
        val n = (JSONTokener(a ?: "null").nextValue() as? String)?.let { JSONArray(it) }; val page = at(r.web); val box = at(r.bar.view).takeIf { r.bar.shown }
        val it = n?.let { val k = page.width() / it.getDouble(4); val p = List(4) { i -> (it.getDouble(i) * k).toInt() }; Rect(page.left + p[0], page.top + p[1], page.left + p[2], page.top + p[3]) }
        Log.i(FakeAi.TAG, "where: $name $it, the box $box, ${if (it == null) "not found" else if (!page.contains(it.centerX(), it.centerY())) "out of sight" else if (box != null && Rect.intersects(it, box)) "covered" else "in sight"}")
    }.start() }
    /** Everything that stands in the browser, for the log: the views, and the page as its own text. */
    fun nodes() { val r = room() ?: return; nodes(r.root, 0); Thread { Log.i("SwoopDiveNodes", "page ${r.host}: " + r.web.ask("document.title+' | '+document.body.innerText+' | '+JSON.stringify([...document.querySelectorAll('input,textarea,select')].map(x=>[x.id,x.type==='password'?x.value.length:x.value]))")) }.start() }
    private fun nodes(v: View, deep: Int) {
        Log.i("SwoopDiveNodes", "${" ".repeat(deep)}${v.javaClass.simpleName} text=${(v as? TextView)?.text} desc=${v.contentDescription} seen=${v.isShown} alpha=${v.alpha} focus=${v.hasFocus()} ${at(v)}")
        if (v is ViewGroup && v !is android.webkit.WebView) for (i in 0 until v.childCount) nodes(v.getChildAt(i), deep + 1)
    }
    /** The browser's engine breaks down under the page. Android has this address for tests. */
    fun crash() { room()?.web?.loadUrl("chrome://crash") }
    /** As Android does it when something changes that no page can be told of: the window is taken away and made anew. */
    fun anew() { val r = room() ?: return; Handler(Looper.getMainLooper()).post { val a = r.context.baseContext as Activity; a.recreate(); Log.i(FakeAi.TAG, "the window ${System.identityHashCode(a)} is taken away") } }
}
