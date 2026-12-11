package com.sirenguard.companion.consequence

import com.sirenguard.companion.snapshot.ReminderCopy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * FR-008 / US2/AC2 / contracts/android-companion-ui.md: Skip unlocks when the
 * video ends, or after minWatchSec when the reminder is a still image (a still
 * has no clip to finish) or when no media view could be built.
 */
class ReminderSkipGateTest {

    @Test
    fun `an image reminder uses the minWatchSec window`() {
        assertFalse(ReminderOverlay.waitsForClipEnd(ReminderCopy.MEDIA_IMAGE, hasMediaView = true))
        assertEquals(10_000L, ReminderOverlay.minWatchMs(10))
    }

    @Test
    fun `a playing video waits for the clip to end`() {
        assertTrue(ReminderOverlay.waitsForClipEnd(ReminderCopy.MEDIA_VIDEO, hasMediaView = true))
    }

    @Test
    fun `no media or an unplayable clip uses the minWatchSec window`() {
        assertFalse(ReminderOverlay.waitsForClipEnd(ReminderCopy.MEDIA_NONE, hasMediaView = false))
        // The video file is missing or could not be decoded, so buildMedia()
        // returned null and there is no completion callback to wait for.
        assertFalse(ReminderOverlay.waitsForClipEnd(ReminderCopy.MEDIA_VIDEO, hasMediaView = false))
        assertFalse(ReminderOverlay.waitsForClipEnd(ReminderCopy.MEDIA_IMAGE, hasMediaView = false))
    }

    @Test
    fun `an invalid minWatchSec never unlocks skip instantly`() {
        assertTrue(ReminderOverlay.minWatchMs(0) > 0L)
        assertTrue(ReminderOverlay.minWatchMs(-5) > 0L)
        assertEquals(1000L, ReminderOverlay.minWatchMs(0))
    }

    @Test
    fun `unknown or invalid clip duration falls back to minWatchSec`() {
        assertEquals(10_000L, ReminderOverlay.skipUnlockDelayMs(10, 0))
        assertEquals(10_000L, ReminderOverlay.skipUnlockDelayMs(10, -1))
    }

    @Test
    fun `a longer clip waits for its duration not only minWatchSec`() {
        assertEquals(45_000L, ReminderOverlay.skipUnlockDelayMs(10, 45_000))
    }
}
