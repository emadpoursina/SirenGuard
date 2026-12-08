package com.sirenguard.companion.detection

import android.accessibilityservice.AccessibilityService
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Chrome-only URL reader. Other packages are ignored, and a hidden/empty
 * address (private tab, custom tab, reader mode) never fires.
 */
class ChromeAccessibilityService : AccessibilityService() {

    private val handler = Handler(Looper.getMainLooper())
    private var currentUrl: String? = null

    private val tick = object : Runnable {
        override fun run() {
            evaluateActiveWindow()
            handler.postDelayed(this, TICK_MS)
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        handler.post(tick)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val packageName = event?.packageName?.toString() ?: return
        if (packageName != CHROME_PACKAGE) {
            currentUrl = null
            MonitorRuntime.onChromeUrl(null)
            return
        }
        // A hidden or empty address must never reuse the previous URL.
        currentUrl = readUrl()
        MonitorRuntime.onChromeUrl(currentUrl)
    }

    override fun onInterrupt() {
        currentUrl = null
        MonitorRuntime.onChromeUrl(null)
    }

    override fun onDestroy() {
        handler.removeCallbacks(tick)
        currentUrl = null
        if (instance === this) {
            instance = null
        }
        super.onDestroy()
    }

    fun goHome(): Boolean = performGlobalAction(GLOBAL_ACTION_HOME)

    private fun evaluateActiveWindow() {
        val root = rootInActiveWindow
        val packageName = root?.packageName?.toString()
        if (packageName != CHROME_PACKAGE) {
            currentUrl = null
            MonitorRuntime.onChromeUrl(null)
            return
        }
        val url = readUrl(root)
        currentUrl = url
        MonitorRuntime.onChromeUrl(url)
    }

    private fun readUrl(root: AccessibilityNodeInfo? = rootInActiveWindow): String? {
        val activeRoot = root ?: return null
        for (id in URL_VIEW_IDS) {
            val nodes = activeRoot.findAccessibilityNodeInfosByViewId(id) ?: continue
            for (node in nodes) {
                if (!node.isVisibleToUser) continue
                val text = node.text?.toString()?.trim()
                if (!text.isNullOrEmpty()) {
                    return text
                }
            }
        }
        return null
    }

    companion object {
        const val CHROME_PACKAGE = "com.android.chrome"
        private const val TICK_MS = 1_000L
        private val URL_VIEW_IDS = listOf(
            "com.android.chrome:id/url_bar",
            "com.android.chrome:id/search_box_text",
            "com.android.chrome:id/omnibox",
        )

        @Volatile
        var instance: ChromeAccessibilityService? = null
            private set
    }
}
