package com.sirenguard.companion.ui

import androidx.appcompat.app.AppCompatActivity
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.sirenguard.companion.detection.MonitorService
import com.sirenguard.companion.pairing.PairingClient
import com.sirenguard.companion.snapshot.PairingSession
import com.sirenguard.companion.snapshot.SnapshotStore

/** Pair screen: Mac IP/hostname, optional port (default 45118) and code. */
class PairingActivity : AppCompatActivity() {

    private lateinit var store: SnapshotStore
    private lateinit var hostInput: EditText
    private lateinit var portInput: EditText
    private lateinit var codeInput: EditText
    private lateinit var pairButton: Button
    private lateinit var statusText: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = SnapshotStore(this)
        setContentView(buildView())
    }

    override fun onResume() {
        super.onResume()
        val session = store.readSession()
        if (session != null) {
            statusText.text = "Last synced: ${session.lastSyncedAt ?: "never"}" +
                (session.lastError?.let { "\nLast error: $it" } ?: "")
        }
    }

    private fun buildView(): View {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }

        val title = TextView(this).apply {
            text = "Pair with your Mac"
            textSize = 24f
            setPadding(0, 0, 0, dp(12))
        }

        val help = TextView(this).apply {
            text = "In Siren Guard on the Mac open Settings → General → Android LAN pairing and turn it on. " +
                "Enter this Mac's LAN IP address (or hostname), the port, and the 32-character pairing code."
            textSize = 14f
            setPadding(0, 0, 0, dp(16))
        }

        hostInput = EditText(this).apply {
            hint = "Mac IP or hostname (192.168.1.10)"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine(true)
        }

        portInput = EditText(this).apply {
            hint = "Port"
            inputType = InputType.TYPE_CLASS_NUMBER
            setText(PairingSession.DEFAULT_PORT.toString())
            setSingleLine(true)
        }

        codeInput = EditText(this).apply {
            hint = "Pairing code"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            setSingleLine(true)
        }

        pairButton = Button(this).apply {
            text = "Pair"
            setOnClickListener { pair() }
        }

        statusText = TextView(this).apply {
            textSize = 14f
            setPadding(0, dp(16), 0, 0)
        }

        layout.addView(title)
        layout.addView(help)
        layout.addView(hostInput)
        layout.addView(portInput)
        layout.addView(codeInput)
        layout.addView(pairButton)
        layout.addView(statusText)

        return ScrollView(this).apply { addView(layout) }
    }

    private fun pair() {
        val host = hostInput.text.toString().trim()
        val port = portInput.text.toString().trim().toIntOrNull() ?: PairingSession.DEFAULT_PORT
        val code = codeInput.text.toString().trim()

        if (host.isEmpty()) {
            statusText.text = "Enter the Mac's IP address or hostname."
            return
        }
        if (port !in 1..65535) {
            statusText.text = "Port must be between 1 and 65535."
            return
        }
        if (code.isEmpty()) {
            statusText.text = "Enter the pairing code shown in Siren Guard settings."
            return
        }

        pairButton.isEnabled = false
        statusText.text = "Pairing…"

        Thread {
            val result = PairingClient().pullAndPersist(store, host, port, code)
            runOnUiThread {
                pairButton.isEnabled = true
                if (result.success && result.snapshot != null) {
                    statusText.text = "Paired. Last synced: ${result.snapshot.syncedAt}"
                    MonitorService.start(this)
                    startActivity(android.content.Intent(this, StatusActivity::class.java))
                    finish()
                } else {
                    statusText.text = result.error ?: "Pairing failed. Check the host, port and code."
                }
            }
        }.start()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}
