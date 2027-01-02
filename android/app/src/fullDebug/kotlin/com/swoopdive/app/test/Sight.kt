package com.swoopdive.app.test

import android.graphics.Rect
import android.util.Log
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.swoopdive.app.phone.HandsService

/** What stands on the screen, as the accessibility service is told of it, for the tests of the full version. */
object Sight {
    /** Can the person see the button of this name, or does the box lie over it? Both places as Android tells them, not as the box thinks. */
    fun where(name: String) {
        val all = HandsService.live?.windows ?: return; val screen = Rect(); all.forEach { val r = Rect(); it.getBoundsInScreen(r); screen.union(r) }
        val box = all.filter { it.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY }.map { w -> Rect().also { w.getBoundsInScreen(it) } }.firstOrNull { it.height() < screen.height() * 0.8 }
        fun look(n: AccessibilityNodeInfo): Rect? = if (n.isClickable && (n.text?.toString() == name || n.contentDescription?.toString() == name)) Rect().also { n.getBoundsInScreen(it) } else (0 until n.childCount).firstNotNullOfOrNull { i -> n.getChild(i)?.let { look(it) } }
        val it = all.filter { w -> w.type == AccessibilityWindowInfo.TYPE_APPLICATION }.firstNotNullOfOrNull { w -> w.root?.let { look(it) } }
        Log.i(FakeAi.TAG, "where: $name $it, the box $box, ${if (it == null || box == null) "not found" else if (Rect.intersects(it, box)) "covered" else "in sight"}")
    }
    fun crash() {} // nor an engine of its own
    fun anew() {} // it has no page that could be made anew while it works
    /** Everything Android says of what stands on the screen, for the log. */
    fun nodes() { HandsService.live?.windows?.forEach { w -> w.root?.let { nodes(it, 0) } } }
    private fun nodes(n: AccessibilityNodeInfo, deep: Int) {
        val r = Rect(); n.getBoundsInScreen(r); val more = n.extras?.keySet()?.joinToString { k -> "$k=${n.extras.getCharSequence(k)}" }
        Log.i("SwoopDiveNodes", "${" ".repeat(deep)}${n.className} text=${n.text} desc=${n.contentDescription} hint=${n.hintText} state=${n.stateDescription} tip=${n.tooltipText} pane=${n.paneTitle} label=${n.labeledBy?.text} click=${n.isClickable} edit=${n.isEditable} focus=${n.isFocused} seen=${n.isVisibleToUser} $r $more")
        for (i in 0 until n.childCount) n.getChild(i)?.let { nodes(it, deep + 1) }
    }
}
