package com.sirenguard.companion.ui

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.sirenguard.companion.detection.ChromeAccessibilityService
import com.sirenguard.companion.detection.UsageMonitor

/** Permission rows with an explanation and a deep link when something is missing. */
object PermissionsUi {

    fun render(activity: Activity, container: LinearLayout) {
        container.removeAllViews()

        addRow(
            activity = activity,
            container = container,
            title = "Usage Access",
            granted = UsageMonitor.hasUsageAccess(activity),
            description = "Required to see which app is in the foreground. Without it, app detection stays off; Chrome detection is unaffected.",
            intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS),
        )

        addRow(
            activity = activity,
            container = container,
            title = "Accessibility (Chrome URL)",
            granted = isAccessibilityEnabled(activity),
            description = "Required to read the current Google Chrome address. Without it, Chrome URL detection stays off; app detection is unaffected.",
            intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS),
        )

        addRow(
            activity = activity,
            container = container,
            title = "Display over other apps",
            granted = Settings.canDrawOverlays(activity),
            description = "Required to show the reminder overlay. Without it, the reminder cannot appear and the companion explains instead.",
            intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${activity.packageName}"),
            ),
        )
    }

    private fun addRow(
        activity: Activity,
        container: LinearLayout,
        title: String,
        granted: Boolean,
        description: String,
        intent: Intent,
    ) {
        val row = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(activity, 8), 0, dp(activity, 8))
        }

        val titleView = TextView(activity).apply {
            text = "$title — ${if (granted) "Granted" else "Required"}"
            textSize = 15f
            setTextColor(if (granted) Color.rgb(0, 110, 60) else Color.rgb(160, 40, 30))
        }

        val descriptionView = TextView(activity).apply {
            text = description
            textSize = 13f
            setPadding(0, dp(activity, 2), 0, 0)
        }

        row.addView(titleView)
        row.addView(descriptionView)

        if (!granted) {
            row.addView(
                Button(activity).apply {
                    text = "Open settings"
                    setOnClickListener { activity.startActivity(intent) }
                }
            )
        }

        container.addView(row)
    }

    /**
     * AccessibilityManager reflects the live bound-service list; the secure
     * setting string can lag behind on some OEM builds (Samsung showed
     * "Required" while the service was bound). The secure string stays as a fallback.
     */
    private fun isAccessibilityEnabled(activity: Activity): Boolean {
        val component = ComponentName(activity, ChromeAccessibilityService::class.java)
        val manager = activity.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
        val boundByManager = manager?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            ?.any { info ->
                val serviceInfo = info.resolveInfo?.serviceInfo ?: return@any false
                serviceInfo.packageName == component.packageName && serviceInfo.name == component.className
            } == true
        if (boundByManager) return true

        val enabled = Settings.Secure.getString(
            activity.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
        ) ?: return false
        val flat = component.flattenToString()
        val short = component.flattenToShortString()
        return enabled.split(':').any {
            it.equals(flat, ignoreCase = true) || it.equals(short, ignoreCase = true)
        }
    }

    private fun dp(activity: Activity, value: Int): Int =
        (value * activity.resources.displayMetrics.density).toInt()
}
