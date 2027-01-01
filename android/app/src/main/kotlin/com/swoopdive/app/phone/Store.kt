package com.swoopdive.app.phone

import android.content.Context
import com.swoopdive.app.core.Kept
import com.swoopdive.app.core.Memory
import com.swoopdive.app.core.Sessions
import com.swoopdive.app.core.Skills
import java.io.File
import java.io.IOException

/** What the person wants kept: memory, skills and sessions, in files of the app's own folder. No other app can read them, and they are in no backup. */
class Store private constructor(c: Context) : Kept {
    private val dir = File(c.filesDir, "kept").apply { mkdirs() }
    @Synchronized override fun read(name: String): String = try { File(dir, "$name.json").readText() } catch (_: IOException) { "" }
    /** First beside it, then in its place: a phone that goes off in the middle leaves the old one whole. */
    @Synchronized override fun write(name: String, text: String) { val f = File(dir, "$name.new"); try { f.outputStream().use { it.write(text.toByteArray()); it.fd.sync() }; if (!f.renameTo(File(dir, "$name.json"))) f.delete() } catch (_: IOException) { f.delete() } }
    val memory = Memory(this); val skills = Skills(this); val sessions = Sessions(this)

    companion object {
        private var one: Store? = null
        /** The service and the page work with the same one. */
        @Synchronized fun of(c: Context): Store = one ?: Store(c.applicationContext).also { one = it }
        @Synchronized internal fun anew() { one = null }
    }
}
