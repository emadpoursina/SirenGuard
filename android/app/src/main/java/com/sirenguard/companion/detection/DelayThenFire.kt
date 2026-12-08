package com.sirenguard.companion.detection

/**
 * Delay-then-fire, the same rule as the Mac app trigger: a flagged identity
 * must stay in the foreground for the whole delay. Leaving cancels the pending
 * fire. Invalid delays fall back to 10 seconds and are always > 0.
 */
class DelayThenFire(
    private val defaultDelaySec: Int = SnapshotDelay.DEFAULT,
    private val ownPackage: String? = null,
) {

    private var candidateKey: String? = null
    private var candidateSinceMs: Long = 0L

    val pendingKey: String?
        get() = candidateKey

    fun onForeground(identityKey: String?, nowMs: Long, delaySec: Int = defaultDelaySec): Boolean {
        if (identityKey.isNullOrBlank()) {
            reset()
            return false
        }
        if (ownPackage != null &&
            (identityKey == ownPackage || identityKey == "pkg:$ownPackage")
        ) {
            reset()
            return false
        }

        if (candidateKey != identityKey) {
            candidateKey = identityKey
            candidateSinceMs = nowMs
            return false
        }

        val delay = resolveDelay(delaySec)
        return nowMs - candidateSinceMs >= delay * 1000L
    }

    fun reset() {
        candidateKey = null
        candidateSinceMs = 0L
    }

    companion object {
        const val DEFAULT_DELAY_SEC = 10

        fun resolveDelay(value: Int?): Int {
            return if (value != null && value > 0) value else DEFAULT_DELAY_SEC
        }
    }
}

object SnapshotDelay {
    const val DEFAULT = 10
}
