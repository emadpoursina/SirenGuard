package com.sirenguard.companion.ui

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.sirenguard.companion.snapshot.Snapshot

/**
 * Confirmation phrase plus 30-second countdown, the same friction as the Mac.
 * An empty snapshot phrase means the Mac has no phrase, so it is not required;
 * the countdown still runs.
 */
object FrictionGate {

    const val COUNTDOWN_SEC = 30

    fun request(
        activity: Activity,
        snapshot: Snapshot,
        actionLabel: String,
        onConfirmed: () -> Unit,
    ) {
        val layout = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(activity, 20), dp(activity, 8), dp(activity, 20), 0)
        }

        val explanation = TextView(activity).apply {
            text = if (snapshot.phraseRequired) {
                "Type the confirmation phrase from the Mac reminder settings, then wait for the countdown."
            } else {
                "No confirmation phrase is set on the Mac. Wait for the countdown to finish."
            }
            textSize = 14f
        }

        val phraseInput = EditText(activity).apply {
            hint = "Confirmation phrase"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            visibility = if (snapshot.phraseRequired) android.view.View.VISIBLE else android.view.View.GONE
        }

        val countdown = TextView(activity).apply {
            text = "Confirm in $COUNTDOWN_SEC seconds"
            textSize = 14f
            setPadding(0, dp(activity, 12), 0, 0)
        }

        layout.addView(explanation)
        layout.addView(phraseInput)
        layout.addView(countdown)

        val dialog = AlertDialog.Builder(activity)
            .setTitle(actionLabel)
            .setView(layout)
            .setPositiveButton("Confirm", null)
            .setNegativeButton("Cancel", null)
            .create()

        val handler = Handler(Looper.getMainLooper())
        var remaining = COUNTDOWN_SEC
        var tick: Runnable? = null

        dialog.setOnShowListener {
            val positive = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
            positive.isEnabled = false
            tick = object : Runnable {
                override fun run() {
                    if (!dialog.isShowing) return
                    if (remaining > 0) {
                        countdown.text = "Confirm in $remaining seconds"
                        remaining -= 1
                        handler.postDelayed(this, 1_000L)
                    } else {
                        countdown.text = "Countdown complete"
                        positive.isEnabled = true
                    }
                }
            }
            handler.postDelayed(tick!!, 0L)

            positive.setOnClickListener {
                if (!positive.isEnabled) return@setOnClickListener
                if (snapshot.phraseRequired &&
                    phraseInput.text.toString() != snapshot.confirmationPhrase
                ) {
                    phraseInput.error = "Phrase does not match"
                    return@setOnClickListener
                }
                dialog.dismiss()
                onConfirmed()
            }
        }

        dialog.setOnDismissListener {
            tick?.let { handler.removeCallbacks(it) }
        }
        dialog.show()
    }

    private fun dp(activity: Activity, value: Int): Int =
        (value * activity.resources.displayMetrics.density).toInt()
}
