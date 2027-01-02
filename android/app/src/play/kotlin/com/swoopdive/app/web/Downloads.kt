package com.swoopdive.app.web

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.os.SystemClock
import android.webkit.CookieManager
import android.webkit.URLUtil

/** What a page wants to save on the phone. Nothing is saved by itself: the person is asked first, and programs are refused altogether. */
object Downloads {
    private val PROGRAMS = Regex("\\.(?:apk|apks|apkm|xapk|aab)$", RegexOption.IGNORE_CASE)
    /** No path in it, nothing that cannot be seen, and not longer than a name is. */
    fun clean(name: String): String { val n = name.replace(Regex("[\\p{C}/\\\\:*?\"<>|\\u202a-\\u202e]"), "_").trim(' ', '.'); return if (n.length <= 100) n.ifEmpty { "file" } else n.take(80) + n.substring(n.length - 20) }
    fun program(name: String, type: String?) = PROGRAMS.containsMatchIn(name.trim()) || type?.contains("vnd.android.package-archive", true) == true
    fun size(bytes: Long): String = if (bytes < 0) "" else if (bytes < 1000) "$bytes bytes" else if (bytes < 999_500) "${(bytes + 500) / 1000} KB" else "%.1f MB".format(java.util.Locale.ENGLISH, bytes / 1e6)
    fun name(url: String, says: String?, type: String?) = clean(URLUtil.guessFileName(url, says, type))

    /** Android fetches it into the phone's folder Downloads and shows its own notice. [over] hears whether it is really there; it is called from another thread. */
    fun save(c: Context, url: String, name: String, type: String?, browser: String?, over: (Boolean) -> Unit) {
        val m = c.getSystemService(DownloadManager::class.java)
        val id = try {
            m.enqueue(DownloadManager.Request(Uri.parse(url)).apply {
                if (!type.isNullOrEmpty()) setMimeType(type); setTitle(name); setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED); setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                CookieManager.getInstance().getCookie(url)?.let { addRequestHeader("Cookie", it) }; browser?.let { addRequestHeader("User-Agent", it) }
            })
        } catch (_: RuntimeException) { return over(false) }
        Thread({
            val end = SystemClock.uptimeMillis() + 600_000; var good: Boolean? = null
            while (good == null && SystemClock.uptimeMillis() < end) {
                SystemClock.sleep(250)
                good = m.query(DownloadManager.Query().setFilterById(id))?.use { q -> if (!q.moveToFirst()) false else when (q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))) { DownloadManager.STATUS_SUCCESSFUL -> true; DownloadManager.STATUS_FAILED -> false; else -> null } }
            }
            over(good == true)
        }, "swoopdive-save").apply { isDaemon = true }.start()
    }
}
