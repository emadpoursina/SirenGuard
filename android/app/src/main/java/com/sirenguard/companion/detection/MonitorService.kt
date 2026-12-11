package com.sirenguard.companion.detection

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.content.ContextCompat
import com.sirenguard.companion.R
import com.sirenguard.companion.pairing.PairingClient
import com.sirenguard.companion.pairing.PairingSync
import com.sirenguard.companion.ui.StatusActivity

/**
 * Persistent specialUse foreground service. Detection runs while other apps are
 * in front; stopping the service (Quit) stops app detection until started again.
 */
class MonitorService : Service() {

    private var usageMonitor: UsageMonitor? = null
    private val handler = Handler(Looper.getMainLooper())

    private val poll = object : Runnable {
        override fun run() {
            PairingSync.pull(this@MonitorService)
            handler.postDelayed(this, PairingClient.POLL_INTERVAL_MS)
        }
    }

    override fun onCreate() {
        super.onCreate()
        MonitorRuntime.init(this)
        MonitorRuntime.startMonitoring(this)
        createChannel()
        startForeground(NOTIFICATION_ID, buildNotification())

        usageMonitor = UsageMonitor(
            context = this,
            onForeground = { packageName ->
                MonitorRuntime.onForegroundPackage(packageName)
            },
        ).also { it.start() }

        PairingSync.pull(this)
        handler.postDelayed(poll, PairingClient.POLL_INTERVAL_MS)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        handler.removeCallbacks(poll)
        usageMonitor?.stop()
        usageMonitor = null
        MonitorRuntime.stopMonitoring()
        super.onDestroy()
    }

    private fun createChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.monitor_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.monitor_notification_text)
            setShowBadge(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, StatusActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle(getString(R.string.monitor_notification_title))
            .setContentText(getString(R.string.monitor_notification_text))
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "siren_guard_monitoring"
        private const val NOTIFICATION_ID = 45118

        fun start(context: Context) {
            // Set the flag before the service binds so the status screen
            // does not still say "off" after Start monitoring.
            MonitorRuntime.startMonitoring(context)
            ContextCompat.startForegroundService(
                context,
                Intent(context, MonitorService::class.java),
            )
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, MonitorService::class.java))
        }
    }
}
