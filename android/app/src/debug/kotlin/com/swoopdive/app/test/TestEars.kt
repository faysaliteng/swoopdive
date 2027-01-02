package com.swoopdive.app.test

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionService
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log

/**
 * A speech recognition that is spoken to in writing, for the tests: everything between it and SwoopDive is Android's own way, only the sound is missing.
 * It is in no other build.
 */
class TestEars : RecognitionService() {
    override fun onStartListening(i: Intent, c: Callback) { now = c; segments = Build.VERSION.SDK_INT >= 33 && i.hasExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION); Log.i(FakeAi.TAG, "ear: on, in pieces: $segments"); try { c.readyForSpeech(Bundle()) } catch (_: android.os.RemoteException) {} }
    override fun onStopListening(c: Callback) {}
    override fun onCancel(c: Callback) { if (now === c) now = null; Log.i(FakeAi.TAG, "ear: off") }

    override fun onDestroy() { if (now != null) Log.i(FakeAi.TAG, "ear: off"); now = null; super.onDestroy() }

    companion object {
        private var now: Callback? = null; private var segments = false
        fun hear(words: String, whole: Boolean) {
            val c = now ?: return Unit.also { Log.i(FakeAi.TAG, "ear: nobody listens") }; val b = Bundle().apply { putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(words)) }
            try { if (!whole) c.partialResults(b) else if (segments && Build.VERSION.SDK_INT >= 33) c.segmentResults(b) else { now = null; c.results(b) } } catch (_: android.os.RemoteException) {}
        }
    }
}
