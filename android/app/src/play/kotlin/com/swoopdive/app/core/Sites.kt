package com.swoopdive.app.core

/**
 * Sites that SwoopDive leaves to the person: it neither reads nor taps there, and no picture of them is taken. The person uses them by hand in the same browser.
 * Whoever adds one writes its domain here; everything below that domain counts too.
 */
object Sites {
    /** Google does not let other programs work its sites by themselves. Its addresses in all countries (google.de, google.co.uk) are meant by the line below as well. */
    private val GOOGLE = listOf("google.com", "youtube.com", "youtu.be", "youtube-nocookie.com", "gmail.com", "googlemail.com", "blogger.com", "google.dev", "withgoogle.com", "goo.gl", "g.co")
    private val GOOGLES = Regex("(?:^|\\.)google\\.(?:com?\\.)?[a-z]{2,3}$")
    /** Where the password managers show what they keep. */
    private val VAULTS = listOf("bitwarden.com" to "Bitwarden", "bitwarden.eu" to "Bitwarden", "1password.com" to "1Password", "1password.eu" to "1Password", "1password.ca" to "1Password", "passwords.google.com" to "Google Password Manager",
        "lastpass.com" to "LastPass", "dashlane.com" to "Dashlane", "keepersecurity.com" to "Keeper", "keepersecurity.eu" to "Keeper", "nordpass.com" to "NordPass", "pass.proton.me" to "Proton Pass", "enpass.io" to "Enpass",
        "roboform.com" to "RoboForm", "vault.zoho.com" to "Zoho Vault", "vault.zoho.eu" to "Zoho Vault", "vault.zoho.in" to "Zoho Vault")

    private fun below(host: String, site: String) = host == site || host.endsWith(".$site")
    /** What the AI hears that is in front instead of the page; null: this site is open to it. */
    fun left(site: String): String? {
        val host = site.lowercase().substringBefore(':').trimEnd('.')
        return VAULTS.firstOrNull { below(host, it.first) }?.second ?: if (GOOGLE.any { below(host, it) } || GOOGLES.containsMatchIn(host)) "one of Google's own sites" else null
    }
}
