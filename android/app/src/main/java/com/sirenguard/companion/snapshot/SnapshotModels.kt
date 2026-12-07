package com.sirenguard.companion.snapshot

import org.json.JSONArray
import org.json.JSONObject

/** A flagged Android app as maintained on the Mac. */
data class AndroidApp(
    val displayName: String,
    val packageName: String,
)

/** Reminder media/copy copied from the Mac snapshot. */
data class ReminderCopy(
    val caption: String = "",
    val minWatchSec: Int = Snapshot.DEFAULT_MIN_WATCH_SEC,
    val mediaKind: String = MEDIA_NONE,
    val mediaContentType: String? = null,
    val mediaBytes: Long? = null,
    val mediaSha256: String? = null,
) {
    val hasMedia: Boolean
        get() = mediaKind == MEDIA_VIDEO || mediaKind == MEDIA_IMAGE

    fun toJson(): JSONObject {
        return JSONObject()
            .put("caption", caption)
            .put("minWatchSec", minWatchSec)
            .put("mediaKind", mediaKind)
            .put("mediaContentType", mediaContentType ?: JSONObject.NULL)
            .put("mediaBytes", mediaBytes ?: JSONObject.NULL)
            .put("mediaSha256", mediaSha256 ?: JSONObject.NULL)
    }

    companion object {
        const val MEDIA_VIDEO = "video"
        const val MEDIA_IMAGE = "image"
        const val MEDIA_NONE = "none"

        fun fromJson(obj: JSONObject?): ReminderCopy {
            if (obj == null) {
                return ReminderCopy()
            }
            val kind = obj.optString("mediaKind", MEDIA_NONE)
            val mediaKind = when (kind) {
                MEDIA_VIDEO, MEDIA_IMAGE -> kind
                else -> MEDIA_NONE
            }
            val minWatchSec = obj.optInt("minWatchSec", Snapshot.DEFAULT_MIN_WATCH_SEC)
            return ReminderCopy(
                caption = obj.optString("caption", ""),
                minWatchSec = if (minWatchSec > 0) minWatchSec else Snapshot.DEFAULT_MIN_WATCH_SEC,
                mediaKind = mediaKind,
                mediaContentType = if (obj.has("mediaContentType") && !obj.isNull("mediaContentType")) {
                    obj.optString("mediaContentType")
                } else {
                    null
                },
                mediaBytes = if (obj.has("mediaBytes") && !obj.isNull("mediaBytes")) {
                    obj.optLong("mediaBytes")
                } else {
                    null
                },
                mediaSha256 = if (obj.has("mediaSha256") && !obj.isNull("mediaSha256")) {
                    obj.optString("mediaSha256")
                } else {
                    null
                },
            )
        }
    }
}

/**
 * The last successful Mac snapshot. Detection reads only this file, so the
 * phone keeps working while the Mac is asleep or off the LAN.
 */
data class Snapshot(
    val schemaVersion: Int = SCHEMA_VERSION,
    val syncedAt: String = "",
    val androidApps: List<AndroidApp> = emptyList(),
    val websiteTargets: List<String> = emptyList(),
    val appDetectionEnabled: Boolean = false,
    val websiteDetectionEnabled: Boolean = false,
    val appDelaySec: Int = DEFAULT_DELAY_SEC,
    val websiteDelaySec: Int = DEFAULT_DELAY_SEC,
    val confirmationPhrase: String = "",
    val pauseMinutesAllowed: List<Int> = DEFAULT_PAUSE_MINUTES,
    val reminder: ReminderCopy = ReminderCopy(),
) {
    /** Empty phrase means the Mac has no phrase configured, so it is not required. */
    val phraseRequired: Boolean
        get() = confirmationPhrase.isNotEmpty()

    fun flaggedPackages(): Set<String> = androidApps.map { it.packageName }.toSet()

    fun toJson(): JSONObject {
        val apps = JSONArray()
        androidApps.forEach { app ->
            apps.put(
                JSONObject()
                    .put("displayName", app.displayName)
                    .put("packageName", app.packageName)
            )
        }
        val targets = JSONArray()
        websiteTargets.forEach { targets.put(it) }
        val minutes = JSONArray()
        pauseMinutesAllowed.forEach { minutes.put(it) }
        return JSONObject()
            .put("schemaVersion", schemaVersion)
            .put("syncedAt", syncedAt)
            .put("androidApps", apps)
            .put("websiteTargets", targets)
            .put("appDetectionEnabled", appDetectionEnabled)
            .put("websiteDetectionEnabled", websiteDetectionEnabled)
            .put("appDelaySec", appDelaySec)
            .put("websiteDelaySec", websiteDelaySec)
            .put("confirmationPhrase", confirmationPhrase)
            .put("pauseMinutesAllowed", minutes)
            .put("reminder", reminder.toJson())
    }

    companion object {
        const val SCHEMA_VERSION = 1
        const val DEFAULT_DELAY_SEC = 10
        const val DEFAULT_MIN_WATCH_SEC = 10
        val DEFAULT_PAUSE_MINUTES = listOf(5, 10, 15, 20, 30)

        fun normalizeDelay(value: Int?): Int {
            return if (value != null && value > 0) value else DEFAULT_DELAY_SEC
        }

        fun fromJson(json: String): Snapshot = fromJson(JSONObject(json))

        fun fromJson(obj: JSONObject): Snapshot {
            val apps = mutableListOf<AndroidApp>()
            val appsArray = obj.optJSONArray("androidApps")
            if (appsArray != null) {
                for (i in 0 until appsArray.length()) {
                    val entry = appsArray.optJSONObject(i) ?: continue
                    val packageName = entry.optString("packageName", "").trim()
                    if (packageName.isEmpty()) continue
                    val displayName = entry.optString("displayName", "").trim()
                    apps.add(
                        AndroidApp(
                            displayName = displayName.ifEmpty { packageName },
                            packageName = packageName,
                        )
                    )
                }
            }

            val targets = mutableListOf<String>()
            val targetsArray = obj.optJSONArray("websiteTargets")
            if (targetsArray != null) {
                for (i in 0 until targetsArray.length()) {
                    val target = targetsArray.optString(i, "").trim()
                    if (target.isNotEmpty()) targets.add(target)
                }
            }

            return Snapshot(
                schemaVersion = obj.optInt("schemaVersion", SCHEMA_VERSION),
                syncedAt = obj.optString("syncedAt", ""),
                androidApps = apps,
                websiteTargets = targets,
                appDetectionEnabled = obj.optBoolean("appDetectionEnabled", false),
                websiteDetectionEnabled = obj.optBoolean("websiteDetectionEnabled", false),
                appDelaySec = normalizeDelay(obj.optInt("appDelaySec", 0)),
                websiteDelaySec = normalizeDelay(obj.optInt("websiteDelaySec", 0)),
                confirmationPhrase = obj.optString("confirmationPhrase", ""),
                pauseMinutesAllowed = DEFAULT_PAUSE_MINUTES,
                reminder = ReminderCopy.fromJson(obj.optJSONObject("reminder")),
            )
        }
    }
}
