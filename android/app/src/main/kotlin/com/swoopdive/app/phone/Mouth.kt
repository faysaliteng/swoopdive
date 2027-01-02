package com.swoopdive.app.phone

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.textclassifier.TextClassificationManager
import android.view.textclassifier.TextLanguage
import java.util.Locale

/** Says things aloud with the voice the phone has, in the language the words are in. The newest sentence counts: it takes the place of the one before. */
class Mouth(private val c: Context, private val begins: (String) -> Unit, private val ends: () -> Unit) {
    private val main = Handler(Looper.getMainLooper()); private val side = HandlerThread("swoopdive-mouth").apply { start() }; private val back = Handler(side.looper)
    private var tts: TextToSpeech? = null; private var ready = false; private var broken = false; private var waits: String? = null; private var n = 0
    @Volatile private var now = ""
    /** 1 is as fast, and as loud, as the phone's settings say. */
    var rate = 1f; var loud = 1f
    val talking get() = now.isNotEmpty()

    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val audio = c.getSystemService(AudioManager::class.java)
    /** Music gets quieter meanwhile. */
    private val quieter = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attributes).build()

    /** Gets the voice ready, so that the first word does not have to wait for it. */
    fun warm() {
        if (tts != null || broken) return
        tts = TextToSpeech(c) { status -> main.post {
            val t = tts ?: return@post
            if (status != TextToSpeech.SUCCESS) { broken = true; waits = null; t.shutdown(); tts = null; return@post }
            t.setAudioAttributes(attributes); t.setOnUtteranceProgressListener(ear); ready = true; waits?.let { waits = null; say(it) }
        } }
    }
    private val ear = object : UtteranceProgressListener() {
        override fun onStart(id: String?) {}
        override fun onDone(id: String?) = over(id)
        @Deprecated("Deprecated in Java") override fun onError(id: String?) = over(id)
        override fun onError(id: String?, code: Int) = over(id)
        override fun onStop(id: String?, interrupted: Boolean) = over(id)
    }
    private fun over(id: String?) { main.post { if (id == "s$n" && now.isNotEmpty()) { now = ""; audio.abandonAudioFocusRequest(quieter); ends() } } }

    fun say(text: String) {
        val t = spoken(text); if (t.isEmpty()) return
        watch?.invoke(t); warm(); if (broken) return
        if (!ready) { waits = t; return }
        val id = "s${++n}"; now = t
        back.post {
            val l = language(c, t)
            main.post {
                val v = tts; if (v == null || id != "s$n") return@post
                if (v.isLanguageAvailable(l) >= TextToSpeech.LANG_AVAILABLE) v.language = l
                v.setSpeechRate(rate); audio.requestAudioFocus(quieter); begins(t)
                if (v.speak(t, TextToSpeech.QUEUE_FLUSH, Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, loud.coerceIn(0.1f, 1f)) }, id) != TextToSpeech.SUCCESS) over(id)
            }
        }
    }
    /** Silent, at once. */
    fun hush() { waits = null; if (now.isEmpty()) return; n++; now = ""; tts?.stop(); audio.abandonAudioFocusRequest(quieter); ends() }
    fun close() { hush(); tts?.shutdown(); tts = null; ready = false; side.quitSafely() }

    companion object {
        /** For the tests: what is said aloud. */
        var watch: ((String) -> Unit)? = null
        /** Without marks that nobody reads aloud, and not longer than one listens to. */
        fun spoken(text: String): String {
            val t = text.replace(Regex("https?://\\S+"), " ").replace(Regex("[*_#`|<>]+"), " ").replace(Regex("\\s+"), " ").trim(); if (t.length <= 700) return t
            val cut = t.take(700); return cut.take((cut.indexOfLast { it in ".!?।。" } + 1).takeIf { it > 200 } ?: 700)
        }
        /** In which language is this written? By the script where that says it, else Android is asked, on the phone. Not on the main thread. */
        fun language(c: Context, text: String): Locale {
            val mine = Locale.getDefault()
            byScript(text)?.let { l -> return if (mine.language == l) mine else Locale.forLanguageTag(l) }
            val t = try { c.getSystemService(TextClassificationManager::class.java)?.textClassifier?.detectLanguage(TextLanguage.Request.Builder(text).build()) } catch (_: RuntimeException) { null } ?: return mine
            if (t.localeHypothesisCount == 0) return mine; val l = t.getLocale(0); val sure = t.getConfidenceScore(l)
            return if (l.language == mine.language || sure < 0.6f || text.length < 12 && sure < 0.9f) mine else Locale.forLanguageTag(l.language)
        }
        /** The language, when its script alone says it. */
        fun byScript(text: String): String? = SCRIPTS.firstOrNull { (r, _) -> text.count { it in r } > text.length / 4 }?.second
        private val SCRIPTS = listOf('\u0980'..'\u09ff' to "bn", '\u0900'..'\u097f' to "hi", '\u0600'..'\u06ff' to "ar", '\u3040'..'\u30ff' to "ja", '\uac00'..'\ud7af' to "ko", '\u0e00'..'\u0e7f' to "th", '\u0590'..'\u05ff' to "iw", '\u0b80'..'\u0bff' to "ta", '\u0c00'..'\u0c7f' to "te", '\u0370'..'\u03ff' to "el")
    }
}
