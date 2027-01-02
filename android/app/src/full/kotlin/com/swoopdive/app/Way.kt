package com.swoopdive.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.provider.Settings
import com.swoopdive.app.phone.Glass
import com.swoopdive.app.phone.HandsService

/** The full version: it works in every app, once the person has switched on its accessibility service. */
object Way : Ways {
    private val yes = setOf("on", "yes", "true")
    override val switches = listOf(
        Switch("payments", R.string.pay_always, R.string.own_pay_ask, R.string.own_pay_seconds, R.string.own_pay_seconds, { it.payAsk }, { p, x -> p.payAsk = x }, { !(it in yes || it.startsWith("sec") || it.startsWith("auto")) }, { p, v -> !v.startsWith("ask") && p.payAsk }),
        Switch("questions", R.string.answers, R.string.own_answers, R.string.own_leaves, R.string.own_answers, { it.answers }, { p, x -> p.answers = x }, { it in yes }, { p, v -> v == "on" && !p.answers }),
    )
    override val soonPay = R.string.soon_pay
    override fun on(c: Context) = HandsService.live != null
    override val tells = listOf(R.string.tell_access_title to R.string.tell_access, R.string.tell_ai_title to R.string.tell_ai, R.string.tell_not_title to R.string.tell_not)
    override fun access(a: MainActivity, on: Boolean) = with(a) { if (!on) step(R.string.step_one); card {
        put(row(state(on), title(R.string.step_access)))
        val idle = !on && HandsService.switchedOn(context)
        put(soft(if (on) R.string.step_access_on else if (idle) R.string.step_access_idle else R.string.step_access_off), 6f)
        put(button(R.string.open_access, if (on) Glass.Look.PLAIN else Glass.Look.MAIN, on) { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }, 10f, !on)
        if (!on && !idle) { put(soft(R.string.step_access_blocked), 12f); put(button(R.string.open_info, Glass.Look.PLAIN, true) { info() }, 8f, false) }
    }; Unit }
    override fun keyFrom(a: MainActivity, service: String) = KEY_PAGES[service]?.let { a.button(R.string.get_key, Glass.Look.QUIET, true) { a.web(it) } }
    override val makers = 0
    override fun before(a: MainActivity, service: String, then: () -> Unit) = then()
    override fun goes(a: Activity, order: String?) { if (order != null) HandsService.live?.desk?.start(order); a.moveTaskToBack(true) }
    override fun off() { HandsService.live?.let { it.desk.close(); it.disableSelf() } }
}

/** Where the services hand out their keys. Credit is sold there too, and an app on Google Play may not lead there; so this list is in the full version only. */
val KEY_PAGES = mapOf(
    "openai" to "https://platform.openai.com/api-keys",
    "anthropic" to "https://platform.claude.com/settings/keys",
    "gemini" to "https://aistudio.google.com/apikey",
    "openrouter" to "https://openrouter.ai/settings/keys",
    "perplexity" to "https://console.perplexity.ai",
    "xai" to "https://console.x.ai",
    "deepseek" to "https://platform.deepseek.com/api_keys",
    "mistral" to "https://console.mistral.ai/api-keys",
    "groq" to "https://console.groq.com/keys",
    "qwen" to "https://modelstudio.console.alibabacloud.com",
    "moonshot" to "https://platform.moonshot.ai/console/api-keys",
    "zai" to "https://z.ai/manage-apikey/apikey-list",
)
