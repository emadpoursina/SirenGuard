package com.sirenguard.companion.consequence

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ReEntryBlockTest {

    @Test
    fun `block expires five minutes after Home even if Home failed`() {
        val controller = ConsequenceController()
        assertFalse(controller.observe("app", "pkg:com.example.app", 1_000L, 10))
        assertTrue(controller.observe("app", "pkg:com.example.app", 11_000L, 10))
        assertTrue(controller.markOverlayShown())

        val homeSucceeded = false
        val expires = controller.completeEpisode(11_000L, homeSucceeded)
        assertEquals(11_000L + ReEntryBlock.FIVE_MINUTES_MS, expires)
        assertEquals(expires, controller.block.blockExpiresAt)
        assertTrue(controller.block.isBlocked(11_001L))
    }

    @Test
    fun `relapse on the same identity shows the overlay immediately`() {
        val controller = ConsequenceController()
        controller.observe("app", "pkg:com.example.app", 0L, 10)
        assertTrue(controller.observe("app", "pkg:com.example.app", 10_000L, 10))
        controller.markOverlayShown()
        controller.completeEpisode(10_000L, true)

        // No delay has elapsed, yet the same identity fires again.
        assertTrue(controller.observe("app", "pkg:com.example.app", 10_500L, 10))
    }

    @Test
    fun `a different identity does not bypass the delay`() {
        val controller = ConsequenceController()
        controller.observe("app", "pkg:com.example.app", 0L, 10)
        controller.observe("app", "pkg:com.example.app", 10_000L, 10)
        controller.markOverlayShown()
        controller.completeEpisode(10_000L, true)

        assertFalse(controller.observe("app", "pkg:com.other.app", 10_500L, 10))
        assertFalse(controller.observe("app", "pkg:com.other.app", 20_499L, 10))
        assertTrue(controller.observe("app", "pkg:com.other.app", 20_500L, 10))
    }

    @Test
    fun `a backward clock jump caps the remaining block at five minutes`() {
        val block = ReEntryBlock()
        block.startBlock(1_000_000L, "pkg:com.example.app")

        // Clock jumped back by 15 minutes; the raw difference is 20 minutes.
        val now = 100_000L
        assertTrue(block.isBlocked(now))
        assertEquals(ReEntryBlock.FIVE_MINUTES_MS, block.remainingMs(now))
    }

    @Test
    fun `at most one overlay is visible`() {
        val block = ReEntryBlock()
        assertTrue(block.showOverlay())
        assertFalse(block.showOverlay())
        block.hideOverlay()
        assertTrue(block.showOverlay())
    }

    @Test
    fun `expired block returns to idle so delay then fire applies again`() {
        val block = ReEntryBlock()
        block.startBlock(0L, "pkg:com.example.app")
        assertFalse(block.isBlocked(ReEntryBlock.FIVE_MINUTES_MS))
        assertNull(block.blockExpiresAt)
        assertNull(block.identityKey)
        assertFalse(block.isRelapse(1_000L, "pkg:com.example.app"))
    }
}
