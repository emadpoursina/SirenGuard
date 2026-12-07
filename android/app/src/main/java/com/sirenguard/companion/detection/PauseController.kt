package com.sirenguard.companion.detection

import android.content.Context

/**
 * Pause only from the Mac-allowed durations. A pause is capped at 30 minutes
 * even if a stale or hand-edited value is found.
 */
class PauseController(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun pause(minutes: Int, nowMs: Long = System.currentTimeMillis()): Long? {
        if (minutes !in ALLOWED_MINUTES) return null
        val until = nowMs + minutes * 60_000L
        prefs.edit().putLong(KEY_PAUSED_UNTIL, until).apply()
        return until
    }

    fun pausedUntil(nowMs: Long = System.currentTimeMillis()): Long? {
        val until = prefs.getLong(KEY_PAUSED_UNTIL, 0L)
        if (until <= nowMs || until - nowMs > MAX_PAUSE_MS) {
            if (until != 0L) prefs.edit().remove(KEY_PAUSED_UNTIL).apply()
            return null
        }
        return until
    }

    fun isPaused(nowMs: Long = System.currentTimeMillis()): Boolean {
        return pausedUntil(nowMs) != null
    }

    fun remainingMs(nowMs: Long = System.currentTimeMillis()): Long {
        val until = pausedUntil(nowMs) ?: return 0L
        return (until - nowMs).coerceIn(0L, MAX_PAUSE_MS)
    }

    fun resume() {
        prefs.edit().remove(KEY_PAUSED_UNTIL).apply()
    }

    companion object {
        val ALLOWED_MINUTES = listOf(5, 10, 15, 20, 30)
        const val MAX_PAUSE_MS = 30L * 60L * 1000L
        private const val PREFS = "siren_guard_companion"
        private const val KEY_PAUSED_UNTIL = "paused_until"
    }
}
