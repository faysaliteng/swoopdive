package com.swoopdive.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import com.swoopdive.app.phone.Desk
import com.swoopdive.app.web.Browser

/** The version for Google Play: no accessibility service, not even one that is switched off. It works in its own browser. */
object Way : Ways {
    override val notYet = R.string.not_yet
    override val switches = emptyList<Switch>()
    override val soonPay = R.string.ask_pay // no payment runs off by itself here
    override fun on(c: Context) = true
    override val tells = listOf(R.string.tell_web_title to R.string.tell_web, R.string.tell_ai_title to R.string.tell_ai, R.string.tell_not_title to R.string.tell_not)
    override fun access(a: MainActivity, on: Boolean) {}
    override fun keyFrom(a: MainActivity, service: String) = null
    override fun seen(c: Context): Intent = Intent(c, Browser::class.java).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    /** The page steps aside, and the browser stands there; out of it one comes back here by the small wheel. */
    override fun goes(a: Activity, order: String?) { a.startActivity(seen(a).apply { if (order != null) putExtra(Browser.ORDER, order) }); a.finish() }
    override fun off() { Desk.live?.close() }
}
