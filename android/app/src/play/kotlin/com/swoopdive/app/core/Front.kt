package com.swoopdive.app.core

/** What is in front, in the version for Google Play: a page in its own browser, named "web:" and its host. It sees no other app. */
class Front(private val ownPackage: String, private val ownName: String, private val answers: Boolean, private val managers: (String) -> Boolean) {
    fun zone(s: Screen): Zone = if (s.locked) Zone.Locked else if (s.pkg == ownPackage) Zone.Own else manager(s.pkg)?.let { Zone.Passwords(it) } ?: Zone.Free
    /** The password manager whose page this is, or null. */
    fun manager(pkg: String): String? { val host = pkg.removePrefix("web:").lowercase(); return VAULTS.firstOrNull { (h, _) -> host == h || host.endsWith(".$h") }?.second ?: if (managers(pkg)) "This password manager" else null }
    fun ownSwitch(s: Screen, t: Thing) = false
    fun installs(pkg: String) = false

    private companion object {
        /** Where the password managers show what they keep. */
        val VAULTS = listOf("bitwarden.com" to "Bitwarden", "bitwarden.eu" to "Bitwarden", "1password.com" to "1Password", "1password.eu" to "1Password", "1password.ca" to "1Password", "passwords.google.com" to "Google Password Manager",
            "lastpass.com" to "LastPass", "dashlane.com" to "Dashlane", "keepersecurity.com" to "Keeper", "keepersecurity.eu" to "Keeper", "nordpass.com" to "NordPass", "pass.proton.me" to "Proton Pass", "enpass.io" to "Enpass",
            "roboform.com" to "RoboForm", "vault.zoho.com" to "Zoho Vault", "vault.zoho.eu" to "Zoho Vault", "vault.zoho.in" to "Zoho Vault")
    }
}
