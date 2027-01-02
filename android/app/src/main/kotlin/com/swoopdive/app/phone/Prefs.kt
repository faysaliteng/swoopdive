package com.swoopdive.app.phone

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.swoopdive.app.core.AiAccount
import com.swoopdive.app.core.Door
import com.swoopdive.app.core.Format
import com.swoopdive.app.core.Mode
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Keeps the key of the AI service. It is encrypted with a key of the Android Keystore that never leaves this phone; only the encrypted text is in the app's
 * folder, and the app's folder is in no backup (see the manifest).
 */
class KeyVault(c: Context) {
    private val prefs = c.getSharedPreferences("vault", Context.MODE_PRIVATE)
    private fun secret(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        }.generateKey()
    }
    fun put(value: String) {
        if (value.isEmpty()) return prefs.edit().remove(ITEM).apply()
        val c = Cipher.getInstance(WAY).apply { init(Cipher.ENCRYPT_MODE, secret()) }
        prefs.edit().putString(ITEM, Base64.encodeToString(c.iv + c.doFinal(value.toByteArray()), Base64.NO_WRAP)).apply()
    }
    fun get(): String {
        val b = Base64.decode(prefs.getString(ITEM, null) ?: return "", Base64.NO_WRAP)
        return try { String(Cipher.getInstance(WAY).apply { init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, b, 0, 12)) }.doFinal(b, 12, b.size - 12)) } catch (_: GeneralSecurityException) { "" }
    }
    val has get() = prefs.contains(ITEM)
    private companion object { const val ALIAS = "swoopdive.ai"; const val ITEM = "key"; const val WAY = "AES/GCM/NoPadding" }
}

/** What the person has set. The key is not here, see [KeyVault]. */
class Prefs(c: Context) {
    private val p = c.getSharedPreferences("settings", Context.MODE_PRIVATE)
    val vault = KeyVault(c)
    /** The person has read what SwoopDive needs and why, and said yes. */
    var agreed get() = p.getBoolean("agreed", false); set(v) = p.edit().putBoolean("agreed", v).apply()
    var askedMic get() = p.getBoolean("askedMic", false); set(v) = p.edit().putBoolean("askedMic", v).apply()
    var askedNotice get() = p.getBoolean("notice", false); set(v) = p.edit().putBoolean("notice", v).apply()
    /** The person has read and confirmed what is to be known about this service before it gets anything. */
    fun told(service: String) = p.getBoolean("told.$service", false)
    fun tell(service: String) = p.edit().putBoolean("told.$service", true).apply()
    var service get() = p.getString("service", "") ?: ""; set(v) = p.edit().putString("service", v).apply()
    var url get() = p.getString("url", "") ?: ""; set(v) { if (v != url) p.edit().putString("url", v).remove("door").apply() }
    var model get() = p.getString("model", "") ?: ""; set(v) = p.edit().putString("model", v).apply()
    /** Auto unless the person chooses "Ask first". */
    var mode get() = if (p.getBoolean("auto", true)) Mode.AUTO else Mode.ASK; set(v) = p.edit().putBoolean("auto", v == Mode.AUTO).apply()
    var pictures get() = p.getBoolean("pictures", true); set(v) = p.edit().putBoolean("pictures", v).apply()
    /** What they want to call it. It answers to SwoopDive as well. */
    var name get() = p.getString("name", "") ?: ""; set(v) = p.edit().putString("name", v.trim().replace(Regex("\\s+"), " ").take(40)).apply()
    /** The first page has been left. */
    var named get() = p.getBoolean("named", false); set(v) = p.edit().putBoolean("named", v).apply()
    /** The box stays until the person closes it. */
    var boxOn get() = p.getBoolean("boxOn", true); set(v) = p.edit().putBoolean("boxOn", v).apply()
    /** What the phone asks (may this app use the camera?) is answered by SwoopDive during a job. */
    var answers get() = p.getBoolean("answers", true); set(v) = p.edit().putBoolean("answers", v).apply()
    /** Every payment waits for a yes, also one that the job has asked for. */
    var payAsk get() = p.getBoolean("payAsk", false); set(v) = p.edit().putBoolean("payAsk", v).apply()
    /** While the box is there, it listens for its name. */
    var standby get() = p.getBoolean("standby", true); set(v) = p.edit().putBoolean("standby", v).apply()
    /** When it speaks: "auto" after something was said to it, "on" always, "off" never. */
    var speech get() = p.getString("speech", "auto") ?: "auto"; set(v) = p.edit().putString("speech", v).apply()
    var rate get() = p.getFloat("rate", 1f); set(v) = p.edit().putFloat("rate", v.coerceIn(0.5f, 2.5f)).apply()
    var loud get() = p.getFloat("loud", 1f); set(v) = p.edit().putFloat("loud", v.coerceIn(0.2f, 1f)).apply()
    /** The languages the person speaks, as tags. Empty: those of the phone. */
    var languages get() = (p.getString("languages", "") ?: "").split(',').filter { it.isNotEmpty() }; set(v) = p.edit().putString("languages", v.joinToString(",")).apply()
    /** The phone has no recognition of its own, and the person allows the one that may use the internet. */
    var far get() = p.getBoolean("far", false); set(v) = p.edit().putBoolean("far", v).apply()
    var history get() = p.getBoolean("history", true); set(v) = p.edit().putBoolean("history", v).apply()
    /** Where the address answered last time: its format and its path. */
    var door: Door?
        get() = p.getString("door", null)?.split(' ', limit = 2)?.let { try { Door(Format.valueOf(it[0]), it[1]) } catch (_: Exception) { null } }
        set(v) = p.edit().apply { if (v == null) remove("door") else putString("door", "${v.format} ${v.base}") }.apply()
    /** The person tries it without a key. It counts until an AI is set up. */
    var demo get() = p.getBoolean("demo", false); set(v) = p.edit().putBoolean("demo", v).apply()
    /** Something answers: an AI, or the demo. */
    val can get() = ready || agreed && demo
    val ready get() = agreed && url.isNotEmpty() && model.isNotEmpty()
    fun account() = AiAccount(url, model, vault.get(), door)
}
