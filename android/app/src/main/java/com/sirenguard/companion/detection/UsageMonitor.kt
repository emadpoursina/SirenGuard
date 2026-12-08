package com.sirenguard.companion.detection

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process

/**
 * ~1s foreground-package polling through Usage Access. This is not Device
 * Admin; a denied permission simply keeps app detection off.
 */
class UsageMonitor(
    private val context: Context,
    private val onForeground: (String?) -> Unit,
    private val intervalMs: Long = POLL_INTERVAL_MS,
) {

    private val handler = Handler(Looper.getMainLooper())
    private val usageStats = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    private val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    private var running = false
    private var lastForeground: String? = null

    private val tick = object : Runnable {
        override fun run() {
            if (!running) return
            onForeground(currentForegroundPackage())
            handler.postDelayed(this, intervalMs)
        }
    }

    fun start(): Boolean {
        if (running) return true
        if (!hasUsageAccess(context)) return false
        running = true
        handler.post(tick)
        return true
    }

    fun stop() {
        running = false
        handler.removeCallbacks(tick)
        lastForeground = null
    }

    private fun currentForegroundPackage(): String? {
        if (!powerManager.isInteractive) {
            return null
        }
        val end = System.currentTimeMillis()
        var packageName = latestForeground(end - RECENT_WINDOW_MS, end)
        if (packageName == null) {
            packageName = latestForeground(end - DAY_MS, end)
        }
        if (packageName != null) {
            lastForeground = packageName
        }
        return lastForeground
    }

    private fun latestForeground(begin: Long, end: Long): String? {
        var latestTs = 0L
        var latestPackage: String? = null
        val events = usageStats.queryEvents(begin, end)
        val event = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val isForeground = event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND ||
                event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
            if (!isForeground) continue
            if (event.timeStamp >= latestTs) {
                latestTs = event.timeStamp
                latestPackage = event.packageName
            }
        }
        return latestPackage
    }

    companion object {
        const val POLL_INTERVAL_MS = 1_000L
        private const val RECENT_WINDOW_MS = 60_000L
        private const val DAY_MS = 24L * 60L * 60L * 1000L

        @Suppress("DEPRECATION")
        fun hasUsageAccess(context: Context): Boolean {
            val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
            val mode = appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName,
            )
            return mode == AppOpsManager.MODE_ALLOWED
        }
    }
}
