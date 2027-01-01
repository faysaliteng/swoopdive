package com.swoopdive.app.web

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF

/** What nobody but the person may see is black in every picture, a little beyond its edge. */
object Masks {
    private const val EDGE = 3f
    fun paint(b: Bitmap, areas: List<RectF>) { val c = Canvas(b); val p = Paint().apply { color = Color.BLACK }; for (a in areas) c.drawRect(a.left - EDGE, a.top - EDGE, a.right + EDGE, a.bottom + EDGE, p) }
}
