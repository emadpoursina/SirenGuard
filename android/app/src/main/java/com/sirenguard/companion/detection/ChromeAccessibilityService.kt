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
        currentUrl = readChromeUrl()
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
        val url = readChromeUrl()
        currentUrl = url
        MonitorRuntime.onChromeUrl(url)
    }

    /**
     * Chrome's omnibox often lives in a separate toolbar window, so
     * rootInActiveWindow (the page content) misses url_bar. Walk every Chrome
     * window, but only when Chrome is the foreground app.
     */
    private fun readChromeUrl(): String? {
        val roots = chromeRootsIfForeground()
        try {
            for (root in roots) {
                readUrl(root)?.let { return it }
            }
            return null
        } finally {
            roots.forEach { it.recycle() }
        }
    }

    private fun chromeRootsIfForeground(): List<AccessibilityNodeInfo> {
        val roots = mutableListOf<AccessibilityNodeInfo>()
        var foreground = false

        val active = rootInActiveWindow
        if (active != null && active.packageName?.toString() == CHROME_PACKAGE) {
            foreground = true
            roots += active
        } else {
            active?.recycle()
        }

        for (window in windows.orEmpty()) {
            val root = window.root
            val isChrome = root?.packageName?.toString() == CHROME_PACKAGE
            if (root != null && isChrome) {
                if (window.isActive) foreground = true
                roots += root
            } else {
                root?.recycle()
            }
        }

        if (!foreground) {
            roots.forEach { it.recycle() }
            return emptyList()
        }
        return roots
    }

    private fun readUrl(root: AccessibilityNodeInfo): String? {
        for (id in URL_VIEW_IDS) {
            val nodes = root.findAccessibilityNodeInfosByViewId(id) ?: continue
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
