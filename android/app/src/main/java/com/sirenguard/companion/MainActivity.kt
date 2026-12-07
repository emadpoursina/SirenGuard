package com.sirenguard.companion

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import com.sirenguard.companion.snapshot.SnapshotStore
import com.sirenguard.companion.ui.PairingActivity
import com.sirenguard.companion.ui.StatusActivity

/** Chooses the pairing or status screen. Monitoring is started explicitly. */
class MainActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val store = SnapshotStore(this)
        val target = if (store.isPaired()) {
            StatusActivity::class.java
        } else {
            PairingActivity::class.java
        }
        startActivity(Intent(this, target))
        finish()
    }
}
