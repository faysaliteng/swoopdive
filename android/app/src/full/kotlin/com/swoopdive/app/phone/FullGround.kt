package com.swoopdive.app.phone

import android.accessibilityservice.AccessibilityService
import com.swoopdive.app.core.Control
import com.swoopdive.app.core.Hands
import com.swoopdive.app.core.Rules

/** The full version: the desk lives in the accessibility service, its box lies over all apps, and its hands work in every one of them. */
class FullGround(private val s: HandsService) : Ground {
    private lateinit var box: Floating; private val dot = Pointer(s, Over(s))
    override val context get() = s
    override fun hands(rules: Rules, control: Control): Hands = PhoneHands(s, dot, box, rules, control)
    override fun listen(on: Boolean) = s.listen(on)
    override fun keyboard(hidden: Boolean) { s.softKeyboardController.setShowMode(if (hidden) AccessibilityService.SHOW_MODE_HIDDEN else AccessibilityService.SHOW_MODE_AUTO) }
    override fun panel(talk: BoxTalk): Panel = Floating(s, talk).also { box = it }
    override fun pointer(): Dot = dot
}
