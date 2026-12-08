package com.sirenguard.companion.detection

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DelayThenFireTest {

    @Test
    fun `staying in a flagged package for the delay fires`() {
        val delay = DelayThenFire()
        assertFalse(delay.onForeground("pkg:com.example.app", 1_000L, 10))
        assertFalse(delay.onForeground("pkg:com.example.app", 10_999L, 10))
        assertTrue(delay.onForeground("pkg:com.example.app", 11_000L, 10))
    }

    @Test
    fun `leaving cancels the pending fire`() {
        val delay = DelayThenFire()
        assertFalse(delay.onForeground("pkg:com.example.app", 1_000L, 10))
        assertFalse(delay.onForeground(null, 5_000L, 10))
        assertFalse(delay.onForeground("pkg:com.example.app", 20_000L, 10))
        assertFalse(delay.onForeground("pkg:com.example.app", 29_999L, 10))
        assertTrue(delay.onForeground("pkg:com.example.app", 30_000L, 10))
    }

    @Test
    fun `switching to another package restarts the delay`() {
        val delay = DelayThenFire()
        assertFalse(delay.onForeground("pkg:com.example.app", 0L, 10))
        assertFalse(delay.onForeground("pkg:com.other.app", 5_000L, 10))
        assertFalse(delay.onForeground("pkg:com.example.app", 14_000L, 10))
        assertTrue(delay.onForeground("pkg:com.example.app", 24_000L, 10))
    }

    @Test
    fun `invalid delay falls back to ten seconds and stays positive`() {
        val delay = DelayThenFire()
        assertFalse(delay.onForeground("pkg:com.example.app", 0L, 0))
        assertFalse(delay.onForeground("pkg:com.example.app", 9_999L, 0))
        assertTrue(delay.onForeground("pkg:com.example.app", 10_000L, 0))
        assertTrue(DelayThenFire.resolveDelay(-5) > 0)
        assertTrue(DelayThenFire.resolveDelay(0) > 0)
        assertTrue(DelayThenFire.resolveDelay(null) > 0)
    }

    @Test
    fun `the companion's own package never counts`() {
        val delay = DelayThenFire(ownPackage = "com.sirenguard.companion")
        assertFalse(delay.onForeground("pkg:com.sirenguard.companion", 0L, 1))
        assertFalse(delay.onForeground("pkg:com.sirenguard.companion", 60_000L, 1))
        assertTrue(delay.pendingKey == null)
    }
}
