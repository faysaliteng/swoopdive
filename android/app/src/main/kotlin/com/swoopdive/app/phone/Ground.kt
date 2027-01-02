package com.swoopdive.app.phone

import android.content.Context
import android.view.View
import com.swoopdive.app.core.*

/**
 * What the desk needs from the place where it lives. In the full version that is the accessibility service, in the one for Google Play the app's own browser.
 * Everything here is used on the main thread; the hands themselves work on the thread of their job.
 */
interface Ground {
    val context: Context
    /** New hands for one job. */
    fun hands(rules: Rules, control: Control): Hands
    /** A job begins, or is over: only in between do the hands hear what changes on the screen. */
    fun listen(on: Boolean)
    /** While the hands work, the phone's keyboard stays away. */
    fun keyboard(hidden: Boolean)
    /** What the person sees of SwoopDive and speaks to. */
    fun panel(talk: BoxTalk): Panel
    fun pointer(): Dot
    /** What answers in place of an AI as long as none is set up, where a version has a demo. */
    fun demo(order: String): Ai? = null
}

/** What the person presses or writes in the panel. All of it on the main thread. */
interface BoxTalk {
    fun said(text: String); fun stop(); fun pause(on: Boolean); fun answer(yes: Boolean); fun goOn(); fun mode(m: Mode); fun mic(); fun writing(on: Boolean); fun closed(); fun settings()
}

/** The place where the person sees what is done, and says something: a small box over all apps, or a part of the app's own page. */
interface Panel {
    enum class Ear { OFF, NAME, OPEN }
    val shown: Boolean
    fun show(); fun remove()
    fun mode(m: Mode); fun named(n: String); fun listening(e: Ear)
    /** Words that are being heard. What the person types at the same time stays. */
    fun heard(t: String)
    fun begins(); fun shows(x: Shown)
    /** The job is over: what came out stays to be read, and the field waits for the next words. */
    fun ends(say: String, done: Boolean)
    fun note(t: String)
    /** What is asked, in words: to be read, and to be said aloud. */
    fun question(q: Question): String
}

/** SwoopDive's own pointer, seen at every place that is clicked, pulled or written into. Places are those of the whole screen. */
interface Dot {
    fun show(); fun remove()
    /** For a picture of the screen: not to be seen for a moment. */
    fun hide(on: Boolean)
    /** Goes there, on a light curve as a hand does, and is there when this returns. */
    fun go(x: Float, y: Float)
    /** Runs along while the finger is pulled. */
    fun follow(points: List<Pair<Float, Float>>, ms: Long)
    fun press(on: Boolean); fun writes(on: Boolean)
}

/** What the pointer is painted on: a sheet over everything that takes no touch. */
interface Sheets { fun put(v: View); fun take(v: View) }
