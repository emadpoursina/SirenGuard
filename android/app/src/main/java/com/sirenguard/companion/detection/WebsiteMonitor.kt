package com.sirenguard.companion.detection

import com.sirenguard.companion.match.HostnameMatch
import com.sirenguard.companion.snapshot.Snapshot

/**
 * Chrome-only host/path matching with the snapshot's website targets.
 *
 * This is a pure match: it returns the matched target (or null) and never runs
 * a delay. `ConsequenceController` owns delay-then-fire, so `websiteDelaySec`
 * is applied exactly once and a relapse during the block fires immediately.
 */
class WebsiteMonitor {

    fun evaluate(url: String?, snapshot: Snapshot): String? {
        if (!snapshot.websiteDetectionEnabled || url.isNullOrBlank()) {
            return null
        }
        return HostnameMatch.findMatchingTarget(url, snapshot.websiteTargets)
    }
}
