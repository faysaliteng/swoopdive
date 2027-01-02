package com.swoopdive.app.phone

import android.Manifest
import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.util.Locale

/**
 * What is said becomes text, by Android's own recognition on the phone. It goes on listening until [stop]: when one stretch of hearing ends, the next begins at
 * once. Where the phone has no recognition of its own, the one of its maker is used only when the person has agreed, because that one may send the sound away.
 */
class Voice(private val c: Context, private val part: (String) -> Unit, private val whole: (String) -> Unit, private val ends: (Int) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var r: SpeechRecognizer? = null; private var wanted = false; private var fails = 0; private var begun = 0L; private var heard = false; private var plain = false
    /** Languages whose models are on the phone; asked once. */
    private var has = emptyList<String>(); private var askedFor = false
    val listening get() = wanted
    /** Words that are likely to be said: its name. */
    var names = listOf<String>()
    /** The languages the person speaks, the first one most. */
    var languages = listOf<String>()
    /** The person allows the recognition that may use the internet. */
    var far = false

    fun start() { if (wanted) return; wanted = true; fails = 0; go() }
    fun stop() { wanted = false; main.removeCallbacks(again); r?.cancel(); r?.destroy(); r = null; heard = false }
    /** What was heard has been used. The next words begin with a clean ear. */
    fun fresh() { if (!wanted || !heard) return; r?.cancel(); later(0) }
    /** Other languages or names: from the next stretch on. */
    fun anew() { if (!wanted) return; r?.destroy(); r = null; plain = false; later(0) }

    private val again = Runnable { go() }
    private fun later(ms: Long) { main.removeCallbacks(again); main.postDelayed(again, ms) }

    private fun make(): SpeechRecognizer? = when {
        own != null -> SpeechRecognizer.createSpeechRecognizer(c, own)
        near(c) -> SpeechRecognizer.createOnDeviceSpeechRecognizer(c)
        far && SpeechRecognizer.isRecognitionAvailable(c) -> SpeechRecognizer.createSpeechRecognizer(c)
        else -> null
    }
    private fun go() {
        main.removeCallbacks(again); if (!wanted) return
        val x = r ?: make()?.also { it.setRecognitionListener(ear); r = it }
        if (x == null) { stop(); return ends(NO_RECOGNITION) }
        if (!askedFor && Build.VERSION.SDK_INT >= 33 && near(c) && own == null) { askedFor = true; learn(x) }
        begun = SystemClock.elapsedRealtime(); heard = false
        try { x.startListening(words()) } catch (_: SecurityException) { stop(); ends(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) }
    }

    private val ear = object : RecognitionListener {
        private fun best(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty().trim()
        override fun onPartialResults(b: Bundle?) { val t = best(b); if (wanted && t.isNotEmpty()) { heard = true; fails = 0; part(t) } }
        override fun onSegmentResults(b: Bundle) { val t = best(b); if (wanted && t.isNotEmpty()) { fails = 0; heard = false; whole(t) } }
        override fun onEndOfSegmentedSession() { if (wanted) later(0) }
        override fun onResults(b: Bundle?) { val t = best(b); if (!wanted) return; fails = 0; if (t.isNotEmpty()) whole(t); later(0) }
        override fun onError(e: Int) { if (wanted) broke(e) }
        override fun onReadyForSpeech(b: Bundle?) {} override fun onBeginningOfSpeech() {} override fun onRmsChanged(v: Float) {} override fun onBufferReceived(b: ByteArray?) {} override fun onEndOfSpeech() {} override fun onEvent(t: Int, b: Bundle?) {}
    }
    private fun broke(e: Int) {
        val quick = SystemClock.elapsedRealtime() - begun < 700
        when (e) {
            // Nobody spoke. That is how a stretch of silence ends.
            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> { if (quick) fails++ else fails = 0; later(if (quick) wait() else 0) }
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { stop(); ends(e) }
            SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE, SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> if (!plain) { plain = true; later(100) } else { stop(); ends(e) }
            else -> { if (++fails > MOST) { stop(); return ends(e) }; if (fails > 1) { plain = true; r?.destroy(); r = null }; later(wait()) }
        }
    }
    private fun wait() = minOf(5000L, 150L shl minOf(fails, 5))

    /** Its own language first, then the others of the phone. */
    private fun tags() = languages.ifEmpty { c.resources.configuration.locales.let { l -> (0 until l.size()).map { l[it].toLanguageTag() } } }.ifEmpty { listOf(Locale.getDefault().toLanguageTag()) }
    @SuppressLint("InlinedApi")
    private fun words(): Intent {
        val t = tags(); val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, t[0]).putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true).putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.packageName)
        if (plain || Build.VERSION.SDK_INT < 33) return i
        // One long stretch in pieces, so that no word is lost between two of them.
        i.putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS).putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 900L)
            .putExtra(RecognizerIntent.EXTRA_MASK_OFFENSIVE_WORDS, false).putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(names.flatMap { listOf(it, "Hey $it") } + "stop"))
        val can = t.filter { a -> has.any { same(it, a) } }
        if (Build.VERSION.SDK_INT >= 34 && can.size > 1) i.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION, true).putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES, ArrayList(can))
            .putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_SWITCH, RecognizerIntent.LANGUAGE_SWITCH_QUICK_RESPONSE).putStringArrayListExtra(RecognizerIntent.EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES, ArrayList(can))
        return i
    }
    private fun same(a: String, b: String) = a.equals(b, true) || a.substringBefore('-').equals(b.substringBefore('-'), true)

    /** Which languages are there, and which of the person's are still to be fetched. Android fetches them itself. */
    private fun learn(x: SpeechRecognizer) = support(c, x) { there, can ->
        has = there; val t = tags(); val miss = t.filter { a -> there.none { same(it, a) } && can.any { same(it, a) } }
        if (Build.VERSION.SDK_INT >= 33) miss.take(3).forEach { a -> try { x.triggerModelDownload(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE, a)) } catch (_: RuntimeException) {} }
        if (wanted && there.size > 1 && t.size > 1) later(0)
    }

    companion object {
        const val NO_RECOGNITION = -1; private const val MOST = 6
        /** The test build puts a recognition of its own here, to which the tests speak in writing. */
        var own: ComponentName? = null
        fun allowed(c: Context) = c.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        private fun near(c: Context) = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(c)
        /** The phone has a recognition of its own, which needs no internet. */
        fun there(c: Context) = own != null || near(c)
        /** There is at least one that may use the internet. */
        fun far(c: Context) = SpeechRecognizer.isRecognitionAvailable(c)
        /** [f]: the languages on the phone, and those that can be fetched. */
        fun support(c: Context, x: SpeechRecognizer, f: (List<String>, List<String>) -> Unit) {
            if (Build.VERSION.SDK_INT < 33) return
            try {
                x.checkRecognitionSupport(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH), c.mainExecutor, object : RecognitionSupportCallback {
                    override fun onSupportResult(s: RecognitionSupport) = f(s.installedOnDeviceLanguages, s.supportedOnDeviceLanguages + s.pendingOnDeviceLanguages)
                    override fun onError(e: Int) {}
                })
            } catch (_: RuntimeException) {}
        }
        /** All languages that the phone can hear by itself, for the settings. */
        fun languages(c: Context, f: (List<String>) -> Unit) {
            if (Build.VERSION.SDK_INT < 33 || !near(c)) return f(emptyList())
            val x = SpeechRecognizer.createOnDeviceSpeechRecognizer(c); support(c, x) { a, b -> x.destroy(); f((a + b).distinct().sortedBy { Locale.forLanguageTag(it).displayName }) }
        }
    }
}
