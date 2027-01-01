package com.swoopdive.app

import android.app.Activity
import android.content.Context
import android.view.View

/**
 * What the two versions of the app do differently on their page. Each version has an object `Way` of this kind in its own folder: src/full works in every app
 * through Android's accessibility service, src/play has no such service and works in its own browser.
 */
interface Ways {
    /** This version is not ready to do anything yet: then the page says only that. */
    val notYet: Int? get() = null
    /** The words for answering what the phone itself asks during a job. null: this version never does, whatever the person says. */
    val answers: Answers?
    /** Is there what the hands need? */
    fun on(c: Context): Boolean
    /** What the first page says before the yes: titles and texts. */
    val tells: List<Pair<Int, Int>>
    /** The part of the page about what Android has to switch on: by itself as the first step, or [on] with everything else. Nothing, where nothing is needed. */
    fun access(a: MainActivity, on: Boolean)
    /** The line under the list of services that says where a key comes from. */
    fun keyFrom(a: MainActivity, service: String): View?
    /** The page makes room for the place where the work is done. */
    fun goes(a: Activity)
    /** The person takes back their yes. */
    fun off()
}
class Answers(val ask: Int, val on: Int, val off: Int)
