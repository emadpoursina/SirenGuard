package com.sirenguard.companion.snapshot

import org.json.JSONObject

/** Pairing details stored app-privately on the phone. */
data class PairingSession(
    val host: String,
    val port: Int = DEFAULT_PORT,
    val pairingSecret: String,
    val lastSyncedAt: String? = null,
    val lastError: String? = null,
) {
    fun toJson(): JSONObject {
        return JSONObject()
            .put("host", host)
            .put("port", port)
            .put("pairingSecret", pairingSecret)
            .put("lastSyncedAt", lastSyncedAt ?: JSONObject.NULL)
            .put("lastError", lastError ?: JSONObject.NULL)
    }

    companion object {
        const val DEFAULT_PORT = 45118

        fun fromJson(obj: JSONObject): PairingSession? {
            val host = obj.optString("host", "").trim()
            val secret = obj.optString("pairingSecret", "").trim()
            if (host.isEmpty() || secret.isEmpty()) {
                return null
            }
            val port = obj.optInt("port", DEFAULT_PORT)
            return PairingSession(
                host = host,
                port = if (port in 1..65535) port else DEFAULT_PORT,
                pairingSecret = secret,
                lastSyncedAt = if (obj.has("lastSyncedAt") && !obj.isNull("lastSyncedAt")) {
                    obj.optString("lastSyncedAt")
                } else {
                    null
                },
                lastError = if (obj.has("lastError") && !obj.isNull("lastError")) {
                    obj.optString("lastError")
                } else {
                    null
                },
            )
        }
    }
}
