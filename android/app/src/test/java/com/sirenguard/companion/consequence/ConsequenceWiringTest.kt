package com.sirenguard.companion.consequence

import com.sirenguard.companion.detection.WebsiteMonitor
import com.sirenguard.companion.snapshot.Snapshot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Wiring tests for FR-006 / FR-007 / FR-009 (US2/AC4–AC5, US3/AC1–AC4).
 *
 * The detectors report matches; [ConsequenceController] is the only owner of
 * delay-then-fire, so leaving, pausing or finishing an episode must cancel the
 * live timer and the website delay must be applied exactly once.
 */
class ConsequenceWiringTest {

    private val appKey = "pkg:com.example.app"
    private val siteKey = "site:youtube.com/shorts"

    private fun snapshot(delaySec: Int = 10): Snapshot {
        return Snapshot(
            websiteTargets = listOf("youtube.com/shorts"),
            appDetectionEnabled = true,
            websiteDetectionEnabled = true,
            appDelaySec = delaySec,
            websiteDelaySec = delaySec,
        )
    }

    @Test
    fun `leaving a flagged app cancels the live pending fire`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("app", appKey, 0L, 10))

        // The foreground poll reports a leave: the armed timer must be dropped.
        controller.onAppLeftForeground()

        assertFalse(controller.observe("app", appKey, 5_000L, 10))
        assertFalse(controller.observe("app", appKey, 14_999L, 10))
        assertTrue(controller.observe("app", appKey, 15_000L, 10))
    }

    @Test
    fun `episode end resets the delay so the next visit after the block waits`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("app", appKey, 0L, 10))
        assertTrue(controller.observe("app", appKey, 10_000L, 10))
        assertTrue(controller.markOverlayShown())
        controller.completeEpisode(10_000L, homeSucceeded = true)

        // Block expires: data-model "blocked + now >= blockExpiresAt -> idle".
        val afterBlock = 10_000L + ReEntryBlock.FIVE_MINUTES_MS
        assertFalse(controller.observe("app", appKey, afterBlock, 10))
        assertFalse(controller.observe("app", appKey, afterBlock + 9_999L, 10))
        assertTrue(controller.observe("app", appKey, afterBlock + 10_000L, 10))
    }

    @Test
    fun `pause cancels a pending fire for both detectors`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("app", appKey, 0L, 10))
        assertFalse(controller.observe("site", siteKey, 0L, 10))

        controller.resetDelay()

        assertFalse(controller.observe("app", appKey, 6_000L, 10))
        assertFalse(controller.observe("site", siteKey, 6_000L, 10))
        assertFalse(controller.observe("app", appKey, 15_999L, 10))
        assertFalse(controller.observe("site", siteKey, 15_999L, 10))
        assertTrue(controller.observe("app", appKey, 16_000L, 10))
        assertTrue(controller.observe("site", siteKey, 16_000L, 10))
    }

    @Test
    fun `the app poll does not cancel a pending website fire`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("site", siteKey, 0L, 10))

        // Chrome is in front and is not a flagged app package, so only the app
        // timer is dropped.
        controller.onAppLeftForeground()

        assertFalse(controller.observe("site", siteKey, 9_999L, 10))
        assertTrue(controller.observe("site", siteKey, 10_000L, 10))
    }

    @Test
    fun `leaving the matching site cancels the live pending fire`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("site", siteKey, 0L, 10))

        controller.onSiteLeftForeground()

        assertFalse(controller.observe("site", siteKey, 6_000L, 10))
        assertFalse(controller.observe("site", siteKey, 15_999L, 10))
        assertTrue(controller.observe("site", siteKey, 16_000L, 10))
    }

    @Test
    fun `website monitor is a pure match and the delay is applied exactly once`() {
        val monitor = WebsiteMonitor()
        val controller = ConsequenceController()
        val snap = snapshot()
        val url = "https://www.youtube.com/shorts/abc"

        val target = monitor.evaluate(url, snap)
        assertEquals("youtube.com/shorts", target)

        // WebsiteMonitor has no timer of its own, so the first observe() call
        // arms the delay for the full websiteDelaySec.
        val key = "site:$target"
        val delay = Snapshot.normalizeDelay(snap.websiteDelaySec)
        assertFalse(controller.observe("site", key, 0L, delay))
        assertFalse(controller.observe("site", key, 9_999L, delay))
        assertTrue(controller.observe("site", key, 10_000L, delay))
    }

    @Test
    fun `website monitor returns no target for non-matching or hidden urls`() {
        val monitor = WebsiteMonitor()
        val snap = snapshot()

        assertEquals(
            "youtube.com/shorts",
            monitor.evaluate("https://youtube.com/shorts/abc", snap),
        )
        assertNull(monitor.evaluate("https://youtube.com/watch?v=1", snap))
        assertNull(monitor.evaluate("https://example.com/shorts", snap))
        assertNull(monitor.evaluate(null, snap))
        assertNull(monitor.evaluate("https://youtube.com/shorts/abc", snap.copy(websiteDetectionEnabled = false)))
    }

    @Test
    fun `a website relapse during the block fires immediately`() {
        val monitor = WebsiteMonitor()
        val controller = ConsequenceController()
        val snap = snapshot()

        val target = monitor.evaluate("https://youtube.com/shorts/abc", snap)
        val key = "site:$target"
        assertFalse(controller.observe("site", key, 0L, 10))
        assertTrue(controller.observe("site", key, 10_000L, 10))
        assertTrue(controller.markOverlayShown())
        controller.completeEpisode(10_000L, homeSucceeded = true)

        // Same matching page again 500 ms later: no delay grace.
        val relapse = monitor.evaluate("https://youtube.com/shorts/other", snap)
        assertEquals(target, relapse)
        assertTrue(controller.observe("site", "site:$relapse", 10_500L, 10))
    }
}
