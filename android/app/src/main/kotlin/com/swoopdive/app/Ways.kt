package com.swoopdive.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.view.View
import com.swoopdive.app.phone.Prefs

/**
 * What the two versions of the app do differently on their page. Each version has an object `Way` of this kind in its own folder: src/full works in every app
 * through Android's accessibility service, src/play has no such service and works in its own browser.
 */
interface Ways {
    /** Switches about its manner that only this version has. The person also sets them by their key, in their own words. */
    val switches: List<Switch>
    /** "I press … in … seconds", before something is paid. */
    val soonPay: Int
    /** Is there what the hands need? */
    fun on(c: Context): Boolean
    /** What the first page says before the yes: titles and texts. */
    val tells: List<Pair<Int, Int>>
    /** The part of the page about what Android has to switch on: by itself as the first step, or [on] with everything else. Nothing, where nothing is needed. */
    fun access(a: MainActivity, on: Boolean)
    /** The line under the list of services that says where a key comes from. */
    fun keyFrom(a: MainActivity, service: String): View?
    /** A sentence under the service, whichever it is, or 0. */
    val makers: Int
    /** What the person has to know before this service gets anything; [then] is done at once, or after their yes. */
    fun before(a: MainActivity, service: String, then: () -> Unit)
    /** The way to the demo, as long as no AI is set up. */
    fun demo(a: MainActivity): View? = null
    /** The page makes room for the place where the work is done; [order]: with this to do. */
    fun goes(a: Activity, order: String? = null)
    /** Where the person sees the work, for the notice. */
    fun seen(c: Context): Intent = Intent(c, MainActivity::class.java)
    /** What only this version does when the person says so, by its key and value, and what is said then; null: there is no such thing. [ask]: nothing is done, this is what they are asked when the AI wants it. */
    fun own(c: Context, key: String, value: String, ask: Boolean): String? = null
    /** What only this version has on its page. */
    fun more(a: MainActivity) {}
    /** The person takes back their yes. */
    fun off()
}
/** [on], [off]: what SwoopDive says when it is set. [means]: does this value, told in words, switch it on? [wider]: would this value make SwoopDive ask less than now? [wide]: what the person is asked before that. */
class Switch(val key: String, val label: Int, val on: Int, val off: Int, val wide: Int, val get: (Prefs) -> Boolean, val set: (Prefs, Boolean) -> Unit, val means: (String) -> Boolean, val wider: (Prefs, String) -> Boolean)
