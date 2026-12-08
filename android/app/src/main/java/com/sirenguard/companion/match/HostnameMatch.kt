package com.sirenguard.companion.match

import java.net.URI

/**
 * Kotlin port of siren-guard-extension/hostname-match.js. Same pattern
 * language: host, *.host, host/path, path and leading-star wildcards.
 * Query and fragment are not part of the match.
 */
object HostnameMatch {

    data class Target(val host: String, val path: String)

    private val SCHEME = Regex("^[a-z][a-z0-9+.-]*://", RegexOption.IGNORE_CASE)
    private val HOST = Regex("^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$")
    private val LEADING_WILDCARD = Regex("^\\*\\.?")
    private const val REGEX_SPECIALS = ".+?^\${}()|[]\\"

    fun normalizeHostname(hostname: String?): String? {
        if (hostname.isNullOrBlank()) return null
        return hostname.lowercase().replace(Regex("^www\\."), "")
    }

    fun splitTarget(pattern: String?): Target? {
        if (pattern.isNullOrBlank()) return null
        var raw = pattern.trim().lowercase()
        raw = raw.replace(SCHEME, "").removePrefix("//")
        val cut = raw.indexOfFirst { it == '?' || it == '#' }
        if (cut != -1) {
            raw = raw.substring(0, cut)
        }
        raw = raw.trimEnd('/')
        if (raw.isEmpty()) return null

        val slash = raw.indexOf('/')
        val host = (if (slash == -1) raw else raw.substring(0, slash))
            .replace(Regex("^www\\."), "")
        val path = if (slash == -1) "" else raw.substring(slash)
        if (host.isEmpty()) return null
        return Target(host, path)
    }

    private fun isValidHost(host: String): Boolean {
        val bare = host.replace(LEADING_WILDCARD, "")
        return bare.isNotEmpty() && HOST.matches(bare)
    }

    fun normalizeWebsiteTarget(value: String?): String? {
        val target = splitTarget(value) ?: return null
        if (!isValidHost(target.host)) return null
        if (target.path.isNotEmpty() && target.path.any { it == ' ' || it == '\\' }) {
            return null
        }
        return target.host + target.path
    }

    fun hostnameMatches(hostname: String?, pattern: String?): Boolean {
        val host = normalizeHostname(hostname) ?: return false
        val target = splitTarget(pattern) ?: return false
        val wildcard = target.host.startsWith("*")
        val base = target.host.replace(LEADING_WILDCARD, "")
        if (base.isEmpty()) return false
        return if (wildcard) {
            host == base || host.endsWith(".$base")
        } else {
            host == base
        }
    }

    private fun normalizePath(pathname: String?): String {
        if (pathname.isNullOrBlank()) return "/"
        var path = pathname.lowercase()
        if (!path.startsWith("/")) {
            path = "/$path"
        }
        path = path.trimEnd('/')
        return path.ifEmpty { "/" }
    }

    private fun pathMatches(pathname: String?, patternPath: String?): Boolean {
        val path = normalizePath(pathname)
        val target = normalizePath(patternPath)
        if (target == "/") return true
        if (target.contains('*')) {
            val source = StringBuilder()
            for (character in target) {
                when (character) {
                    '*' -> source.append(".*")
                    in REGEX_SPECIALS -> source.append('\\').append(character)
                    else -> source.append(character)
                }
            }
            return Regex("^$source$").matches(path)
        }
        return path == target || path.startsWith("$target/")
    }

    fun urlMatchesTarget(url: String?, pattern: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val target = splitTarget(pattern) ?: return false
        val absolute = if (SCHEME.containsMatchIn(url)) url else "http://$url"
        val uri = runCatching { URI(absolute) }.getOrNull() ?: return false
        val host = uri.host ?: return false
        if (!hostnameMatches(host, pattern)) return false
        return pathMatches(uri.path, target.path)
    }

    fun findMatchingTarget(url: String?, targets: List<String>?): String? {
        if (url.isNullOrBlank() || targets == null) return null
        for (target in targets) {
            if (urlMatchesTarget(url, target)) {
                return target
            }
        }
        return null
    }
}
