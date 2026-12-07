package com.sirenguard.companion.consequence

/**
 * Five-minute re-entry block after the reminder overlay and Home. A relapse on
 * the same identity shows the overlay immediately, with no delay grace.
 */
class ReEntryBlock(private val blockDurationMs: Long = FIVE_MINUTES_MS) {

    var blockExpiresAt: Long? = null
        private set

    var identityKey: String? = null
        private set

    var overlayVisible: Boolean = false
        private set

    fun startBlock(nowMs: Long, identityKey: String? = this.identityKey): Long {
        this.identityKey = identityKey ?: this.identityKey
        val expires = nowMs + blockDurationMs
        blockExpiresAt = expires
        return expires
    }

    /** Wall-clock expiry. Expired blocks clear themselves. */
    fun isBlocked(nowMs: Long): Boolean {
        val expires = blockExpiresAt ?: return false
        if (nowMs >= expires) {
            clearBlock()
            return false
        }
        return true
    }

    /** If the clock jumps backward, remaining never exceeds five minutes. */
    fun remainingMs(nowMs: Long): Long {
        val expires = blockExpiresAt ?: return 0L
        return (expires - nowMs).coerceIn(0L, blockDurationMs)
    }

    fun isRelapse(nowMs: Long, key: String): Boolean {
        return isBlocked(nowMs) && identityKey == key
    }

    /** One overlay at a time. Returns false when an overlay is already shown. */
    fun showOverlay(): Boolean {
        if (overlayVisible) return false
        overlayVisible = true
        return true
    }

    fun hideOverlay() {
        overlayVisible = false
    }

    fun clearBlock() {
        blockExpiresAt = null
        identityKey = null
        overlayVisible = false
    }

    fun startBlockEvenIfHomeFails(nowMs: Long, identityKey: String?): Long {
        // Home is best-effort; the block starts on the same wall clock either way.
        return startBlock(nowMs, identityKey)
    }

    companion object {
        const val FIVE_MINUTES_MS = 5L * 60L * 1000L
    }
}
