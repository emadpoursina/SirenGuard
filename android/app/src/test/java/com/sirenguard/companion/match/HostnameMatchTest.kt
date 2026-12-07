package com.sirenguard.companion.match

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Parity with repo-root test/hostname-match.test.js. */
class HostnameMatchTest {

    @Test
    fun `wildcard matches apex and subdomains`() {
        assertTrue(HostnameMatch.hostnameMatches("example.com", "*.example.com"))
        assertTrue(HostnameMatch.hostnameMatches("www.example.com", "*.example.com"))
        assertTrue(HostnameMatch.hostnameMatches("music.example.com", "*.example.com"))
        assertFalse(HostnameMatch.hostnameMatches("notexample.com", "*.example.com"))
    }

    @Test
    fun `explicit hostname matches apex and www`() {
        assertTrue(HostnameMatch.hostnameMatches("instagram.com", "instagram.com"))
        assertTrue(HostnameMatch.hostnameMatches("www.instagram.com", "instagram.com"))
        assertTrue(HostnameMatch.hostnameMatches("music.youtube.com", "*.youtube.com"))
    }

    @Test
    fun `hostname matching ignores the path portion`() {
        assertTrue(HostnameMatch.hostnameMatches("www.youtube.com", "youtube.com/shorts"))
        assertTrue(HostnameMatch.hostnameMatches("m.youtube.com", "*.youtube.com/shorts"))
        assertFalse(HostnameMatch.hostnameMatches("vimeo.com", "youtube.com/shorts"))
    }

    @Test
    fun `hostname only targets match every path`() {
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/watch?v=1", "youtube.com"))
        assertTrue(HostnameMatch.urlMatchesTarget("https://www.youtube.com/shorts/abc", "youtube.com"))
    }

    @Test
    fun `path targets match the path and anything under it`() {
        val target = "youtube.com/shorts"
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts", target))
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts/abc", target))
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts/?feature=share", target))
        assertFalse(HostnameMatch.urlMatchesTarget("https://youtube.com/watch", target))
        assertFalse(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts-archive", target))
    }

    @Test
    fun `path targets work with wildcard subdomains`() {
        val target = "*.youtube.com/shorts"
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts/abc", target))
        assertTrue(HostnameMatch.urlMatchesTarget("https://m.youtube.com/shorts/abc", target))
        assertFalse(HostnameMatch.urlMatchesTarget("https://youtube.com/watch", target))
    }

    @Test
    fun `leading star shorthand works like a subdomain wildcard`() {
        val target = "*youtube.com/shorts"
        assertTrue(HostnameMatch.urlMatchesTarget("https://www.youtube.com/shorts/abc", target))
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts/abc", target))
        assertFalse(HostnameMatch.urlMatchesTarget("https://youtube.com/watch", target))
    }

    @Test
    fun `path wildcards match any suffix`() {
        val target = "youtube.com/shorts*"
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts", target))
        assertTrue(HostnameMatch.urlMatchesTarget("https://youtube.com/shorts/abc", target))
        assertFalse(HostnameMatch.urlMatchesTarget("https://youtube.com/watch", target))
    }

    @Test
    fun `query and hash are not part of the match`() {
        assertTrue(
            HostnameMatch.urlMatchesTarget(
                "https://youtube.com/shorts/abc?feature=share#comments",
                "youtube.com/shorts",
            )
        )
        assertFalse(
            HostnameMatch.urlMatchesTarget(
                "https://youtube.com/watch?next=/shorts",
                "youtube.com/shorts",
            )
        )
    }

    @Test
    fun `normalizeWebsiteTarget strips scheme www query and trailing slash`() {
        assertEquals(
            "youtube.com/shorts",
            HostnameMatch.normalizeWebsiteTarget("https://www.YouTube.com/shorts/?feature=share"),
        )
        assertEquals("*.youtube.com", HostnameMatch.normalizeWebsiteTarget("*.youtube.com"))
        assertEquals("*youtube.com/shorts", HostnameMatch.normalizeWebsiteTarget("*youtube.com/shorts"))
        assertNull(HostnameMatch.normalizeWebsiteTarget("not a site"))
    }

    @Test
    fun `findMatchingTarget returns the first configured target`() {
        val targets = listOf("youtube.com/shorts", "youtube.com")
        assertEquals(
            "youtube.com/shorts",
            HostnameMatch.findMatchingTarget("https://youtube.com/shorts/abc", targets),
        )
        assertEquals(
            "youtube.com",
            HostnameMatch.findMatchingTarget("https://youtube.com/watch", targets),
        )
        assertNull(HostnameMatch.findMatchingTarget("https://vimeo.com", targets))
    }
}
