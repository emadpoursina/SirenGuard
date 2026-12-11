package com.sirenguard.companion.detection

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.widget.Toast
import com.sirenguard.companion.consequence.ConsequenceController
import com.sirenguard.companion.consequence.ReminderOverlay
import com.sirenguard.companion.snapshot.Snapshot
import com.sirenguard.companion.snapshot.SnapshotStore

/**
 * Single runtime shared by the foreground monitor and the Chrome accessibility
 * service. Detection keeps working while another app is in front.
 */
object MonitorRuntime {

    @Volatile
    var monitoringEnabled: Boolean = false
        private set

    private var appContext: Context? = null
    private var store: SnapshotStore? = null
    private var pauseController: PauseController? = null
    private var overlay: ReminderOverlay? = null

    private val consequence = ConsequenceController()
    private val websiteMonitor = WebsiteMonitor()

    fun init(context: Context) {
        val app = context.applicationContext
        appContext = app
        if (store == null) {
            store = SnapshotStore(app)
            pauseController = PauseController(app)
            overlay = ReminderOverlay(app)
        }
    }

    fun startMonitoring(context: Context) {
        init(context)
        monitoringEnabled = true
    }

    fun stopMonitoring() {
        monitoringEnabled = false
        consequence.reset()
        overlay?.hide()
    }

    fun store(): SnapshotStore? = store

    fun pauseController(): PauseController? = pauseController

    fun canShowOverlay(): Boolean = overlay?.canDraw() == true

    fun onForegroundPackage(packageName: String?, nowMs: Long = System.currentTimeMillis()) {
        if (!monitoringEnabled) return
        val context = appContext ?: return
        if (pauseController?.isPaused(nowMs) == true) {
            // Pause cancels pending fires for both detectors.
            consequence.resetDelay()
            return
        }

        if (packageName != ChromeAccessibilityService.CHROME_PACKAGE) {
            // Chrome is gone, so a pending website fire is cancelled.
            consequence.onSiteLeftForeground()
        }

        if (packageName.isNullOrBlank() || packageName == context.packageName) {
            consequence.onAppLeftForeground()
            return
        }

        val snapshot = store?.readSnapshot()
        if (snapshot == null || !snapshot.appDetectionEnabled) {
            consequence.onAppLeftForeground()
            return
        }
        if (packageName !in snapshot.flaggedPackages()) {
            consequence.onAppLeftForeground()
            return
        }

        val identity = "pkg:$packageName"
        val delay = Snapshot.normalizeDelay(snapshot.appDelaySec)
        if (!consequence.observe(ConsequenceController.REASON_APP, identity, nowMs, delay)) return
        fire(snapshot)
    }

    fun onChromeUrl(url: String?, nowMs: Long = System.currentTimeMillis()) {
        if (!monitoringEnabled) return
        if (pauseController?.isPaused(nowMs) == true) {
            consequence.onSiteLeftForeground()
            return
        }
        val snapshot = store?.readSnapshot()
        if (snapshot == null || !snapshot.websiteDetectionEnabled) {
            consequence.onSiteLeftForeground()
            return
        }
        // Pure match: the controller below owns the website delay.
        val target = websiteMonitor.evaluate(url, snapshot)
        if (target == null) {
            consequence.onSiteLeftForeground()
            return
        }
        val identity = "site:$target"
        val delay = Snapshot.normalizeDelay(snapshot.websiteDelaySec)
        if (!consequence.observe(ConsequenceController.REASON_SITE, identity, nowMs, delay)) return
        fire(snapshot)
    }

    private fun fire(snapshot: Snapshot) {
        if (!consequence.markOverlayShown()) {
            return
        }
        val shown = overlay?.show(snapshot.reminder, store?.mediaFile()) {
            completeEpisode()
        } ?: false
        if (!shown) {
            // Never silently skip: explain the missing permission, then still
            // leave the app and start the five-minute block.
            Toast.makeText(
                appContext,
                "Siren Guard cannot show the reminder. Allow 'Display over other apps' in the companion status screen.",
                Toast.LENGTH_LONG,
            ).show()
            completeEpisode()
        }
    }

    private fun completeEpisode() {
        val now = System.currentTimeMillis()
        val homeIssued = goHome()
        // completeEpisode() also cancels the live timers, so the next visit
        // after the five-minute block waits the full delay again.
        consequence.completeEpisode(now, homeIssued)
    }

    /**
     * Accessibility GLOBAL_ACTION_HOME first (spec). If it reports failure, or
     * the service is not bound, fall back to the launcher Home intent so the
     * flagged app is still left in front.
     */
    private fun goHome(): Boolean {
        val accessibilityHome = ChromeAccessibilityService.instance?.goHome() ?: false
        if (accessibilityHome) return true
        val context = appContext ?: return false
        val intent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            true
        } catch (error: ActivityNotFoundException) {
            false
        }
    }
}
