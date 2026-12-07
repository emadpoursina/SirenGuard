package com.sirenguard.companion.ui

import androidx.appcompat.app.AppCompatActivity
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.sirenguard.companion.detection.MonitorRuntime
import com.sirenguard.companion.detection.MonitorService
import com.sirenguard.companion.detection.PauseController
import com.sirenguard.companion.pairing.PairingClient
import com.sirenguard.companion.pairing.PairingSync
import com.sirenguard.companion.snapshot.Snapshot
import com.sirenguard.companion.snapshot.SnapshotStore

/** Read-only status screen. No add/edit/delete of lists and no panic button. */
class StatusActivity : AppCompatActivity() {

    private lateinit var store: SnapshotStore
    private lateinit var pauseController: PauseController

    private lateinit var lastSynced: TextView
    private lateinit var counts: TextView
    private lateinit var monitoring: TextView
    private lateinit var errorText: TextView
    private lateinit var permissions: LinearLayout
    private lateinit var refreshButton: Button
    private lateinit var startButton: Button
    private lateinit var pauseButton: Button
    private lateinit var quitButton: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SnapshotStore(this)
        pauseController = PauseController(this)
        MonitorRuntime.init(this)
        if (!store.isPaired()) {
            startActivity(Intent(this, PairingActivity::class.java))
            finish()
            return
        }
        setContentView(buildView())
    }

    override fun onResume() {
        super.onResume()
        if (store.isPaired()) {
            refresh()
        }
    }

    override fun onStart() {
        super.onStart()
        if (store.isPaired()) {
            PairingSync.pull(this) {
                runOnUiThread { if (!isFinishing) refresh() }
            }
        }
    }

    private fun buildView(): View {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }

        val title = TextView(this).apply {
            text = "Siren Guard Companion"
            textSize = 24f
            setPadding(0, 0, 0, dp(12))
        }

        monitoring = TextView(this).apply { textSize = 16f }
        lastSynced = TextView(this).apply { textSize = 14f; setPadding(0, dp(8), 0, 0) }
        counts = TextView(this).apply { textSize = 14f; setPadding(0, dp(8), 0, 0) }
        errorText = TextView(this).apply { textSize = 14f; setPadding(0, dp(8), 0, 0) }

        startButton = Button(this).apply {
            text = "Start monitoring"
            setOnClickListener {
                MonitorService.start(this@StatusActivity)
                refresh()
            }
        }

        refreshButton = Button(this).apply {
            text = "Refresh from Mac"
            setOnClickListener { refreshFromMac() }
        }

        pauseButton = Button(this).apply {
            setOnClickListener { showPausePicker() }
        }

        quitButton = Button(this).apply {
            text = "Quit monitoring"
            setOnClickListener { requestQuit() }
        }

        permissions = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(16), 0, dp(8))
        }

        layout.addView(title)
        layout.addView(monitoring)
        layout.addView(lastSynced)
        layout.addView(counts)
        layout.addView(errorText)
        layout.addView(startButton)
        layout.addView(refreshButton)
        layout.addView(pauseButton)
        layout.addView(quitButton)

        val permissionTitle = TextView(this).apply {
            text = "Permissions"
            textSize = 18f
            setPadding(0, dp(16), 0, dp(4))
        }
        layout.addView(permissionTitle)
        layout.addView(permissions)

        val forget = Button(this).apply {
            text = "Forget pairing"
            setOnClickListener { confirmForget() }
        }
        layout.addView(forget)

        val footnote = TextView(this).apply {
            text = "Lists are managed on the Mac. This screen only shows counts."
            textSize = 12f
            setPadding(0, dp(16), 0, 0)
        }
        layout.addView(footnote)

        return ScrollView(this).apply { addView(layout) }
    }

    private fun refresh() {
        val session = store.readSession()
        val snapshot = store.readSnapshot()
        if (session == null) {
            startActivity(Intent(this, PairingActivity::class.java))
            finish()
            return
        }

        val paused = pauseController.isPaused()
        monitoring.text = when {
            MonitorRuntime.monitoringEnabled && paused ->
                "Paused — ${(pauseController.remainingMs() / 60_000L) + 1} min left"
            MonitorRuntime.monitoringEnabled -> "Monitoring is on"
            else -> "Monitoring is off. If Android stopped it, tap Start monitoring to restore."
        }
        lastSynced.text = "Last synced: ${session.lastSyncedAt ?: "never"}"
        counts.text = if (snapshot == null) {
            "No snapshot yet"
        } else {
            "Android apps: ${snapshot.androidApps.size} · Website patterns: ${snapshot.websiteTargets.size}"
        }
        errorText.text = session.lastError?.let { "Last error: $it" } ?: ""

        startButton.visibility = if (MonitorRuntime.monitoringEnabled) View.GONE else View.VISIBLE
        pauseButton.text = if (paused) "Resume monitoring" else "Pause monitoring"
        pauseButton.setOnClickListener {
            if (pauseController.isPaused()) {
                pauseController.resume()
                refresh()
            } else {
                showPausePicker()
            }
        }

        PermissionsUi.render(this, permissions)
    }

    private fun refreshFromMac() {
        val session = store.readSession() ?: return
        refreshButton.isEnabled = false
        errorText.text = "Refreshing…"
        Thread {
            val result = PairingClient().pullAndPersist(
                store,
                session.host,
                session.port,
                session.pairingSecret,
            )
            runOnUiThread {
                refreshButton.isEnabled = true
                if (!result.success) {
                    errorText.text = result.error ?: "Refresh failed. Keeping the last snapshot."
                }
                refresh()
            }
        }.start()
    }

    private fun showPausePicker() {
        val snapshot = store.readSnapshot() ?: return
        val labels = PauseController.ALLOWED_MINUTES.map { "$it minutes" }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Pause monitoring")
            .setItems(labels) { _, which ->
                val minutes = PauseController.ALLOWED_MINUTES[which]
                FrictionGate.request(this, snapshot, "Pause for $minutes minutes") {
                    pauseController.pause(minutes)
                    refresh()
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun requestQuit() {
        val snapshot = store.readSnapshot() ?: return
        FrictionGate.request(this, snapshot, "Quit monitoring") {
            MonitorService.stop(this)
            MonitorRuntime.stopMonitoring()
            refresh()
        }
    }

    private fun confirmForget() {
        AlertDialog.Builder(this)
            .setTitle("Forget pairing?")
            .setMessage("This clears the local snapshot and stops detection. The Mac lists are unchanged.")
            .setPositiveButton("Forget") { _, _ ->
                MonitorService.stop(this)
                MonitorRuntime.stopMonitoring()
                pauseController.resume()
                store.forgetPairing()
                startActivity(Intent(this, PairingActivity::class.java))
                finish()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
