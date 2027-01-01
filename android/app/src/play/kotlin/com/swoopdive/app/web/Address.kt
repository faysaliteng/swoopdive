package com.swoopdive.app.web

import com.swoopdive.app.BuildConfig
import java.net.InetAddress
import java.text.Normalizer

/** Which addresses the browser opens: web pages with encryption, and none in the person's own network. [url]: to open; else [why] not. */
class Address private constructor(val url: String?, val host: String, val why: String) {
    companion object {
        private val WHOLE = Regex("^(?:([a-z][a-z0-9+.-]*)://)?([^/?#\\\\\\s]+)([/?#]\\S*)?$", RegexOption.IGNORE_CASE)
        /** What begins like "file:" or "intent:", and is not a name with a port. */
        private val KIND = Regex("^([a-z][a-z0-9+.-]*):(?!\\d+(?:[/?#]|$))", RegexOption.IGNORE_CASE)
        private val NAME = Regex("^(?:[\\p{L}\\p{N}](?:[\\p{L}\\p{N}_-]*[\\p{L}\\p{N}])?\\.)+([\\p{L}\\p{N}-]+)$")
        /** Names that lead to a device at home or in an office, never to a page for everybody. */
        private val HOME = Regex("(?:^|\\.)(?:localhost|local|localdomain|internal|intranet|private|corp|home|lan|arpa|test|invalid|box|router|plex\\.direct)$")
        /** The scripted AI and the test page stand on the phone itself. Only the test build may go there. */
        private fun test(host: String) = BuildConfig.DEBUG && host == "127.0.0.1:8799"

        fun read(said: String): Address {
            fun no(why: String) = Address(null, "", why)
            KIND.find(said.trim())?.groupValues?.get(1)?.lowercase()?.let { if (it != "http" && it != "https") return no("only web pages (https://) can be opened, nothing that begins with $it:") }
            val m = WHOLE.matchEntire(said.trim()) ?: return no(PAGES); val (scheme, where, rest) = m.destructured; val host = Normalizer.normalize(where, Normalizer.Form.NFKC).lowercase().trimEnd('.')
            if (test(host)) return Address("http://$host$rest", host, "")
            if ('@' in host) return no("an address with a name before the @ is not opened")
            val name = host.substringBefore(':'); val end = NAME.matchEntire(name)?.groupValues?.get(1)
            if (end == null || !end.any { it.isLetter() } || Regex("0x[0-9a-f]*").matches(end)) return no(if (end == null && scheme.isEmpty() && ':' !in where) PAGES else "only the address of a website is opened, no number and no device in this network")
            if (HOME.containsMatchIn(name)) return no("$name is a place in the person's own network, and SwoopDive does not go there")
            return Address("https://$host$rest", host, "")
        }
        private const val PAGES = "only web pages can be opened, like open https://example.com. SwoopDive works in its own browser and opens no other apps"
        /** Does this address of the network lead home? A name for everybody can point there as well. */
        fun home(a: InetAddress): Boolean { val b = a.address; return a.isLoopbackAddress || a.isAnyLocalAddress || a.isSiteLocalAddress || a.isLinkLocalAddress || b.size == 16 && b[0].toInt() and 0xfe == 0xfc || b.size == 4 && b[0].toInt() == 100 && b[1].toInt() and 0xc0 == 64 }
    }
}
