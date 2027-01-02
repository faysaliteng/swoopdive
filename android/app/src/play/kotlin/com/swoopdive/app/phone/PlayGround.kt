package com.swoopdive.app.phone

import com.swoopdive.app.core.Control
import com.swoopdive.app.core.Demo
import com.swoopdive.app.core.Hands
import com.swoopdive.app.core.Rules
import com.swoopdive.app.web.Room
import com.swoopdive.app.web.WebHands

/** The version for Google Play: the desk lives in the app's own browser. Its bar lies below the page, its pointer over it, and its hands work in this page and nowhere else. */
class PlayGround(private val r: Room) : Ground {
    private val dot = Pointer(r.context, r)
    override val context get() = r.context
    override fun hands(rules: Rules, control: Control): Hands = WebHands(r, dot, rules, control)
    override fun listen(on: Boolean) = r.works(on)
    override fun keyboard(hidden: Boolean) = r.keyboard(hidden)
    override fun panel(talk: BoxTalk): Panel = Bar(r.context, object : BoxTalk by talk { override fun writing(on: Boolean) = r.rests() }).also { r.bar = it }
    override fun pointer(): Dot = dot
    override fun demo(order: String) = if (Prefs(context).demo) Demo.ai(order) else null
}
