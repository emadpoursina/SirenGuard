package com.sirenguard.companion.pairing

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.sirenguard.companion.snapshot.SnapshotStore
import java.util.concurrent.Executors

/**
 * Refreshes the snapshot off the UI thread. Pulls happen on pair, process
 * start, status screen start, explicit Refresh, and every 180 seconds while
 * monitoring runs. Failures keep the previous snapshot.
 */
object PairingSync {

    private val executor = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    @Volatile
    private var inFlight = false

    fun pull(context: Context, onDone: ((PairingResult) -> Unit)? = null) {
        val store = SnapshotStore(context.applicationContext)
        val session = store.readSession()
        if (session == null) {
            return
        }
        if (inFlight) {
            return
        }
        inFlight = true
        executor.execute {
            val result = PairingClient().pullAndPersist(
                store,
                session.host,
                session.port,
                session.pairingSecret,
            )
            inFlight = false
            if (onDone != null) {
                main.post { onDone(result) }
            }
        }
    }
}
