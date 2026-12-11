package com.sirenguard.companion.consequence

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.VideoView
import com.sirenguard.companion.snapshot.ReminderCopy
import java.io.File

/**
 * Full-screen reminder overlay. Skip stays disabled until the video ends, or
 * for minWatchSec when the clip is a still image or not playable (a still has
 * no end event, so the watch window is timed). One overlay at a time.
 * No Device Admin and no lock screen takeover.
 */
class ReminderOverlay(private val context: Context) {

    private val windowManager =
        context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val handler = Handler(Looper.getMainLooper())
    private var root: View? = null
    private var completion: (() -> Unit)? = null
    private var enableSkip: Runnable? = null
    private var finished = false

    fun canDraw(): Boolean = Settings.canDrawOverlays(context)

    fun isShowing(): Boolean = root != null

    fun show(
        reminder: ReminderCopy,
        mediaFile: File?,
        onComplete: () -> Unit,
    ): Boolean {
        if (root != null) return false
        if (!canDraw()) return false

        completion = onComplete
        finished = false

        val container = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.argb(235, 8, 8, 8))
            setPadding(64, 64, 64, 64)
            isClickable = true
        }

        val caption = TextView(context).apply {
            text = reminder.caption
            setTextColor(Color.WHITE)
            textSize = 22f
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 24)
        }

        val skip = Button(context).apply {
            text = "Skip"
            isEnabled = false
            setOnClickListener { finish() }
        }

        val mediaView = buildMedia(reminder, mediaFile) {
            skip.isEnabled = true
        }

        if (mediaView != null) {
            container.addView(
                mediaView,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    0,
                    1f,
                )
            )
        }
        container.addView(caption)
        container.addView(skip)

        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            type,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.CENTER
        }

        return try {
            windowManager.addView(container, params)
            root = container
            // Timed Skip for stills and missing clips. Videos keep the same
            // timer as a safety net: overlay VideoView on some OEMs never
            // fires onCompletion, so waiting only for the clip would trap Skip.
            scheduleSkipUnlock(skip, minWatchMs(reminder.minWatchSec))
            true
        } catch (_: Exception) {
            completion = null
            false
        }
    }

    private fun scheduleSkipUnlock(skip: Button, delayMs: Long) {
        enableSkip?.let { handler.removeCallbacks(it) }
        val runnable = Runnable {
            if (!finished) {
                skip.isEnabled = true
            }
        }
        enableSkip = runnable
        handler.postDelayed(runnable, delayMs)
    }

    /** Removes the overlay without running the completion callback. */
    fun hide() {
        finished = true
        completion = null
        removeRoot()
    }

    private fun finish() {
        if (finished) return
        finished = true
        val callback = completion
        completion = null
        removeRoot()
        callback?.invoke()
    }

    private fun removeRoot() {
        enableSkip?.let { handler.removeCallbacks(it) }
        enableSkip = null
        val view = root ?: return
        root = null
        runCatching { windowManager.removeView(view) }
    }

    private fun buildMedia(
        reminder: ReminderCopy,
        mediaFile: File?,
        onPlaybackEnd: () -> Unit,
    ): View? {
        if (mediaFile == null || !mediaFile.isFile || mediaFile.length() == 0L) {
            return null
        }
        return when (reminder.mediaKind) {
            ReminderCopy.MEDIA_VIDEO -> buildVideo(mediaFile, onPlaybackEnd)
            ReminderCopy.MEDIA_IMAGE -> buildImage(mediaFile)
            else -> null
        }
    }

    private fun buildVideo(mediaFile: File, onPlaybackEnd: () -> Unit): View {
        val video = VideoView(context)
        video.setOnPreparedListener { player ->
            player.isLooping = false
            video.start()
        }
        video.setOnCompletionListener { onPlaybackEnd() }
        video.setOnErrorListener { _, _, _ ->
            // A broken clip must not trap the operator behind a dead overlay.
            onPlaybackEnd()
            true
        }
        video.setVideoPath(mediaFile.absolutePath)
        return video
    }

    private fun buildImage(mediaFile: File): View? {
        val bitmap = BitmapFactory.decodeFile(mediaFile.absolutePath) ?: return null
        return ImageView(context).apply {
            setImageBitmap(bitmap)
            scaleType = ImageView.ScaleType.FIT_CENTER
            adjustViewBounds = true
        }
    }

    companion object {
        /**
         * Skip is gated by the clip only when a video view can play. A still
         * image has no end event, so `minWatchSec` times the wait instead
         * (FR-008, US2/AC2).
         */
        fun waitsForClipEnd(mediaKind: String, hasMediaView: Boolean): Boolean {
            return hasMediaView && mediaKind == ReminderCopy.MEDIA_VIDEO
        }

        /** Never zero: an invalid `minWatchSec` falls back to one second. */
        fun minWatchMs(minWatchSec: Int): Long {
            return minWatchSec.coerceAtLeast(1) * 1000L
        }

        /** Clip duration when known; otherwise the min-watch window. */
        fun skipUnlockDelayMs(minWatchSec: Int, clipDurationMs: Int): Long {
            val minMs = minWatchMs(minWatchSec)
            if (clipDurationMs <= 0) {
                return minMs
            }
            return maxOf(minMs, clipDurationMs.toLong())
        }
    }
}
