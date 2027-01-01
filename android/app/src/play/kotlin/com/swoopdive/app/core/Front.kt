package com.swoopdive.app.core

/** What is in front, in the version for Google Play: a page in its own browser. It sees no other app. */
class Front(private val ownPackage: String, private val ownName: String, private val answers: Boolean, private val managers: (String) -> Boolean) {
    fun zone(s: Screen): Zone = if (s.locked) Zone.Locked else if (s.pkg == ownPackage) Zone.Own else manager(s.pkg)?.let { Zone.Passwords(it) } ?: Zone.Free
    fun manager(pkg: String): String? = if (managers(pkg)) "This password manager" else null
    fun managerNamed(app: String) = false
    fun ownSwitch(s: Screen, t: Thing) = false
    fun installs(pkg: String) = false
}
