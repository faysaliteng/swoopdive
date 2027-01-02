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
    /** As the website calls it. Android's own way to guess it gives a file another ending when the website does not say what kind it is, and then a program does not look like one any more; it is asked only where there is no name with an ending. */
    fun name(url: String, says: String?, type: String?) = clean(given(says) ?: last(url) ?: URLUtil.guessFileName(url, says, type))
    private val ENDS = Regex(".\\.[\\p{L}\\p{N}]{1,10}$")
    /** The name in "attachment; filename=…", in both of its writings. */
    internal fun given(says: String?): String? {
        val s = says ?: return null; val n = Regex("filename\\*\\s*=\\s*([\\w-]+)'[^']*'([^;\\s]+)", RegexOption.IGNORE_CASE).find(s)?.let { m -> try { java.net.URLDecoder.decode(m.groupValues[2].replace("+", "%2B"), m.groupValues[1]) } catch (_: Exception) { null } }
            ?: Regex("filename\\s*=\\s*(?:\"((?:[^\"\\\\]|\\\\.)*)\"|([^;\\s]+))", RegexOption.IGNORE_CASE).find(s)?.let { m -> m.groupValues[1].replace(Regex("\\\\(.)"), "$1").ifEmpty { m.groupValues[2] } }
        return n?.trim()?.takeIf { ENDS.containsMatchIn(it) }
    }
    private fun last(url: String): String? = Uri.parse(url).takeIf { it.isHierarchical }?.lastPathSegment?.trim()?.takeIf { ENDS.containsMatchIn(it) }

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
