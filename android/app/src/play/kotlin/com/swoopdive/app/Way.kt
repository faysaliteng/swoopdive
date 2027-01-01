package com.swoopdive.app

import android.app.Activity
import android.content.Context

/** The version for Google Play: no accessibility service, not even one that is switched off. It works in its own browser. */
object Way : Ways {
    override val notYet = R.string.not_yet
    override val switches = emptyList<Switch>()
    override val soonPay = R.string.ask_pay // no payment runs off by itself here
    override fun on(c: Context) = true
    override val tells = listOf(R.string.tell_web_title to R.string.tell_web, R.string.tell_ai_title to R.string.tell_ai, R.string.tell_not_title to R.string.tell_not)
    override fun access(a: MainActivity, on: Boolean) {}
    override fun keyFrom(a: MainActivity, service: String) = null
    override fun goes(a: Activity) = a.finish()
    override fun off() {}
}
