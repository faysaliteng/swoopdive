package com.swoopdive.app.core

/** Whose window is in front, in the version that works in every app: SwoopDive's own, a password manager's, a question of the system, or one where the hands are free. */
class Front(private val ownPackage: String, private val ownName: String, private val answers: Boolean, private val managers: (String) -> Boolean) {

    fun zone(s: Screen): Zone {
        if (s.locked) return Zone.Locked
        val pkg = s.pkg; val page = "${s.activity} ${s.title}"
        if (pkg == ownPackage) return Zone.Own
        if (SYSTEM_PAGES.containsMatchIn(s.activity)) return Zone.System
        if (QUESTIONS.containsMatchIn(pkg) || QUESTION_PAGES.containsMatchIn(s.activity)) return if (answers && !aboutMe(s)) Zone.Free else Zone.System
        if (SYSTEM.any { pkg == it || pkg.startsWith("$it.") }) return Zone.System
        // A page of its own that the system puts in front (not its bars and not the notices) is a question: recording the screen, a computer on the cable.
        if (pkg == "com.android.systemui" && s.front?.system == false) return if (answers && !aboutMe(s)) Zone.Free else Zone.System
        manager(pkg)?.let { return Zone.Passwords(it) }
        if (PASSWORD_PAGES.containsMatchIn(s.activity) && (pkg.startsWith("com.google.android.gms") || pkg.contains("settings"))) return Zone.Passwords("The password page of this phone")
        if (settings(pkg) && about(s, page)) return Zone.Own
        return Zone.Free
    }

    /** What SwoopDive itself may do is never its own to answer. */
    private fun aboutMe(s: Screen): Boolean { val own = Regex("(?<![\\p{L}\\p{N}])" + Regex.escape(ownName) + "(?![\\p{L}\\p{N}])", RegexOption.IGNORE_CASE); return own.containsMatchIn(s.title) || s.things.any { own.containsMatchIn(it.words) } }
    /** SwoopDive's own switch in a list of the settings. */
    fun ownSwitch(s: Screen, t: Thing) = settings(s.pkg) && Regex("(?<![\\p{L}\\p{N}])" + Regex.escape(ownName) + "(?![\\p{L}\\p{N}])", RegexOption.IGNORE_CASE).containsMatchIn(t.words)
    /** Is this the system's question about installing, removing or allowing something? */
    fun installs(pkg: String) = QUESTIONS.containsMatchIn(pkg)
    private fun settings(pkg: String) = pkg.endsWith(".settings") || pkg.contains(".settings.") || pkg.contains("securitycenter") || pkg.contains("safetycenter")
    /** A page of the settings about SwoopDive: its name is the title, or stands above everything that can be pressed. */
    private fun about(s: Screen, page: String): Boolean {
        val own = Regex("(?<![\\p{L}\\p{N}])" + Regex.escape(ownName) + "(?![\\p{L}\\p{N}])", RegexOption.IGNORE_CASE)
        if (own.containsMatchIn(page)) return true
        val head = s.things.filter { it.area.cy < s.h * 0.35 && !it.control }.any { own.matches(it.name.trim()) || own.containsMatchIn(it.name) && it.name.length < ownName.length + 14 }
        return head
    }

    /** The name of the password manager an app is, or null. */
    fun manager(pkg: String): String? = MANAGERS.entries.firstOrNull { (p, _) -> pkg == p || pkg.startsWith("$p.") }?.value ?: if (managers(pkg)) "This password manager" else null
    /** Does this order to open an app mean a password manager? */
    fun managerNamed(app: String): Boolean = MANAGER_NAMES.containsMatchIn(app.trim())

    private companion object {
        val I = RegexOption.IGNORE_CASE
        /** Apps of the system that ask who may do what, install, remove, or hand out what is kept. */
        val SYSTEM = listOf("com.android.credentialmanager", "com.google.android.credentialmanager", "com.android.certinstaller", "com.android.keychain", "com.android.managedprovisioning")
        /** What an app may do, what is installed or removed, a VPN, a device that wants to connect: SwoopDive answers these when the person lets it. */
        val QUESTIONS = Regex("\\.(?:permissioncontroller|packageinstaller)(?:\\.|$)|^com\\.android\\.(?:vpndialogs|companiondevicemanager)(?:\\.|$)", I)
        val QUESTION_PAGES = Regex("MediaProjection|GrantPermission|RequestPermission|RequestRole|SlicePermission", I)
        /** Who may control the whole phone, and its lock: that stays the person's in any case. */
        val SYSTEM_PAGES = Regex("UsbDebugging|UsbPermission|UsbConfirm|DeviceAdminAdd|ConfirmLock|ConfirmDevice|ConfirmCredential|BiometricPrompt|ChooseLock|AccessibilityServiceWarning", I)
        val PASSWORD_PAGES = Regex("password|credential|passkey", I)
        val MANAGERS = linkedMapOf(
            "com.onepassword.android" to "1Password", "com.agilebits.onepassword" to "1Password", "com.x8bit.bitwarden" to "Bitwarden", "com.bitwarden" to "Bitwarden", "com.callpod.android_apps.keeper" to "Keeper",
            "com.lastpass" to "LastPass", "com.dashlane" to "Dashlane", "com.nordpass" to "NordPass", "proton.android.pass" to "Proton Pass", "io.enpass" to "Enpass", "com.siber.roboform" to "RoboForm",
            "keepass2android" to "Keepass2Android", "com.kunzisoft.keepass" to "KeePassDX", "com.samsung.android.samsungpass" to "Samsung Pass", "com.samsung.android.samsungpassautofill" to "Samsung Pass", "com.zoho.vault" to "Zoho Vault",
            "com.google.android.apps.passwordmanager" to "Google Password Manager",
        )
        val MANAGER_NAMES = Regex("^(?:1 ?password|bitwarden|keeper(?: password manager| security)?|lastpass|dashlane|nordpass|proton ?pass|enpass|roboform|keepass\\S*|samsung pass|zoho vault|(?:google )?password manager|passwords)$", I)
    }
}
