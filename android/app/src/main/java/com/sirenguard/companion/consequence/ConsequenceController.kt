package com.sirenguard.companion.consequence

import com.sirenguard.companion.detection.DelayThenFire

/**
 * Ties delay-then-fire, the overlay and the five-minute re-entry block into one
 * episode. The controller is fed by the Usage Access and Chrome detectors and
 * owns the only live delay state: detectors report matches, not fires.
 *
 * Each detector gets its own timer so a Chrome visit cannot be cancelled by the
 * foreground-app poll (Chrome is usually not a flagged package) and vice versa.
 */
class ConsequenceController(
    val block: ReEntryBlock = ReEntryBlock(),
    private val appDelay: DelayThenFire = DelayThenFire(),
    private val siteDelay: DelayThenFire = DelayThenFire(),
) {

    var reason: String? = null
        private set

    var identityKey: String? = null
        private set

    val overlayVisible: Boolean
        get() = block.overlayVisible

    /**
     * Returns true when the overlay should fire now. A relapse on the same
     * identity during the block fires immediately with no delay grace; every
     * other case arms the normal delay-then-fire for that detector.
     */
    fun observe(
        reason: String,
        identityKey: String,
        nowMs: Long,
        delaySec: Int,
    ): Boolean {
        this.reason = reason
        this.identityKey = identityKey
        val delayThenFire = delayFor(reason)
        if (block.isRelapse(nowMs, identityKey)) {
            // No grace on relapse, and drop any half-run timer so the next
            // visit after the block expires waits the full delay again.
            delayThenFire.reset()
            return true
        }
        return delayThenFire.onForeground(identityKey, nowMs, delaySec)
    }

    fun markOverlayShown(): Boolean = block.showOverlay()

    /**
     * Skip/dismiss finished: Home is best-effort, then the block starts on the
     * same wall clock even when Home failed.
     */
    fun completeEpisode(nowMs: Long, homeSucceeded: Boolean): Long {
        val key = identityKey
        block.hideOverlay()
        // Episode end is also a leave: cancel the live timers so the next
        // visit after the block expires starts the delay from zero.
        resetDelay()
        return block.startBlockEvenIfHomeFails(nowMs, key)
    }

    /** The flagged app left the foreground; cancels its pending fire. */
    fun onAppLeftForeground() {
        appDelay.reset()
    }

    /** Chrome left the matching page (or moved to another URL); cancels its pending fire. */
    fun onSiteLeftForeground() {
        siteDelay.reset()
    }

    /** Pause, quit, stop monitoring, or an episode end cancels every pending fire. */
    fun resetDelay() {
        appDelay.reset()
        siteDelay.reset()
    }

    fun reset() {
        resetDelay()
        block.clearBlock()
        reason = null
        identityKey = null
    }

    private fun delayFor(reason: String): DelayThenFire =
        if (reason == REASON_SITE) siteDelay else appDelay

    companion object {
        const val REASON_APP = "app"
        const val REASON_SITE = "site"
    }
}
