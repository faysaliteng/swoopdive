package com.swoopdive.app.phone

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import com.swoopdive.app.core.Names
import com.swoopdive.app.core.Rules

/** The apps a person can start on this phone, by their names. */
class Apps(private val c: Context, private val rules: Rules) {
    private val p = c.packageManager
    private val names = HashMap<String, String>()
    fun nameOf(pkg: String): String = names.getOrPut(pkg) { try { p.getApplicationLabel(p.getApplicationInfo(pkg, 0)).toString() } catch (_: Exception) { pkg.substringAfterLast('.') } }

    private class App(val name: String, val intent: Intent, val pkg: String)
    private fun all(): List<App> = p.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { r ->
        App(r.loadLabel(p).toString(), Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(r.activityInfo.packageName, r.activityInfo.name), r.activityInfo.packageName)
    }

    /** null: it is open now. Else why not, for the AI. */
    fun open(said: String): String? {
        val n = Names.norm(said).removeSuffix(" app")
        if (Regex("^https?://\\S+$", RegexOption.IGNORE_CASE).matches(said.trim())) return start(Intent(Intent.ACTION_VIEW, Uri.parse(said.trim())).addCategory(Intent.CATEGORY_BROWSABLE), said)
        if (said.contains("://") || said.startsWith("/")) return "only apps and web pages (https://…) can be opened like this"
        val l = all().filter { it.pkg != c.packageName }
        val hit = l.firstOrNull { Names.norm(it.name) == n || it.pkg == said } ?: KNOWN[n]?.let { return start(it(), said) }
            ?: l.filter { Names.norm(it.name).split(' ').contains(n) || Names.norm(it.name).startsWith(n) }.minByOrNull { it.name.length } ?: l.filter { Names.norm(it.name).length > 3 && n.contains(Names.norm(it.name)) }.maxByOrNull { it.name.length }
            ?: return "no app here is called \"$said\"; there are: " + l.filter { rules.manager(it.pkg) == null }.map { it.name }.distinct().sorted().take(60).joinToString(", ")
        if (rules.manager(hit.pkg) != null) return "this is a password manager, and those are hidden from you"
        return start(hit.intent, said)
    }
    private fun start(i: Intent, said: String): String? = try { c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)); null } catch (_: ActivityNotFoundException) { "nothing on this phone opens \"$said\"" } catch (_: SecurityException) { "\"$said\" does not let itself be opened" }

    private companion object {
        fun main(category: String) = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, category)
        /** What people call them, whatever the maker of the phone calls them. */
        val KNOWN: Map<String, () -> Intent> = mapOf(
            "browser" to { main(Intent.CATEGORY_APP_BROWSER) }, "web browser" to { main(Intent.CATEGORY_APP_BROWSER) }, "internet" to { main(Intent.CATEGORY_APP_BROWSER) },
            "settings" to { Intent(Settings.ACTION_SETTINGS) }, "phone" to { Intent(Intent.ACTION_DIAL) }, "dialer" to { Intent(Intent.ACTION_DIAL) }, "contacts" to { main(Intent.CATEGORY_APP_CONTACTS) }, "messages" to { main(Intent.CATEGORY_APP_MESSAGING) }, "sms" to { main(Intent.CATEGORY_APP_MESSAGING) },
            "mail" to { main(Intent.CATEGORY_APP_EMAIL) }, "email" to { main(Intent.CATEGORY_APP_EMAIL) }, "calendar" to { main(Intent.CATEGORY_APP_CALENDAR) }, "calculator" to { main(Intent.CATEGORY_APP_CALCULATOR) }, "maps" to { main(Intent.CATEGORY_APP_MAPS) },
            "music" to { main(Intent.CATEGORY_APP_MUSIC) }, "gallery" to { main(Intent.CATEGORY_APP_GALLERY) }, "photos" to { main(Intent.CATEGORY_APP_GALLERY) }, "files" to { main(Intent.CATEGORY_APP_FILES) }, "app store" to { main(Intent.CATEGORY_APP_MARKET) },
            "clock" to { Intent(AlarmClock.ACTION_SHOW_ALARMS) }, "alarm" to { Intent(AlarmClock.ACTION_SHOW_ALARMS) }, "camera" to { Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA) },
        )
    }
}
