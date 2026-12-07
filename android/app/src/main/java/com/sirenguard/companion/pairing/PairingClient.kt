package com.sirenguard.companion.pairing

import com.sirenguard.companion.snapshot.PairingSession
import com.sirenguard.companion.snapshot.Snapshot
import com.sirenguard.companion.snapshot.SnapshotStore
import org.json.JSONObject
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant

data class PairingResult(
    val success: Boolean,
    val snapshot: Snapshot? = null,
    val error: String? = null,
)

/**
 * GET-only LAN client. The pairing secret travels only in the Authorization
 * header, never in the URL, and a failed pull never writes a snapshot.
 */
class PairingClient(
    private val connectTimeoutMs: Int = 8_000,
    private val readTimeoutMs: Int = 8_000,
) {

    fun pull(host: String, port: Int, secret: String): PairingResult {
        val cleanHost = host.trim()
            .removePrefix("http://")
            .removePrefix("https://")
            .trimEnd('/')
        if (cleanHost.isEmpty()) {
            return PairingResult(false, error = "Enter the Mac's IP address or hostname.")
        }
        if (port !in 1..65535) {
            return PairingResult(false, error = "Port must be between 1 and 65535.")
        }
        if (secret.isBlank()) {
            return PairingResult(false, error = "Enter the pairing code from Siren Guard settings.")
        }

        val health = get(cleanHost, port, "/v1/health", secret, MAX_SNAPSHOT_BYTES)
            ?: return PairingResult(
                false,
                error = "Could not reach the Mac pairing service. Check the IP/hostname, port and that LAN pairing is on."
            )
        if (health.code == HttpURLConnection.HTTP_UNAUTHORIZED) {
            return PairingResult(false, error = "Wrong pairing code.")
        }
        if (health.code != HttpURLConnection.HTTP_OK) {
            return PairingResult(false, error = "Mac pairing service returned HTTP ${health.code}.")
        }
        val healthJson = runCatching { JSONObject(health.body) }.getOrNull()
        if (healthJson?.optBoolean("ok", false) != true) {
            return PairingResult(false, error = "Mac pairing service did not confirm pairing.")
        }

        val response = get(cleanHost, port, "/v1/snapshot", secret, MAX_SNAPSHOT_BYTES)
            ?: return PairingResult(false, error = "Could not fetch the snapshot from the Mac.")
        if (response.code == HttpURLConnection.HTTP_UNAUTHORIZED) {
            return PairingResult(false, error = "Wrong pairing code.")
        }
        if (response.code != HttpURLConnection.HTTP_OK) {
            return PairingResult(false, error = "Mac pairing service returned HTTP ${response.code}.")
        }

        val snapshot = runCatching { Snapshot.fromJson(response.body) }.getOrNull()
            ?: return PairingResult(false, error = "The Mac returned a snapshot that could not be read.")
        if (snapshot.schemaVersion != Snapshot.SCHEMA_VERSION) {
            return PairingResult(
                false,
                error = "Unsupported snapshot version ${snapshot.schemaVersion}. Update the companion.",
            )
        }
        return PairingResult(true, snapshot = snapshot)
    }

    /**
     * Pull and persist. Snapshot and media are written only after HTTP 200.
     */
    fun pullAndPersist(
        store: SnapshotStore,
        host: String,
        port: Int,
        secret: String,
    ): PairingResult {
        val result = pull(host, port, secret)
        if (!result.success || result.snapshot == null) {
            if (store.readSession() != null) {
                store.updateLastError(result.error)
            }
            return result
        }

        val snapshot = result.snapshot
        if (!store.saveSnapshot(snapshot)) {
            val error = "Unsupported snapshot version ${snapshot.schemaVersion}. Kept the previous snapshot."
            if (store.readSession() != null) store.updateLastError(error)
            return PairingResult(false, error = error)
        }

        if (snapshot.reminder.hasMedia) {
            val media = fetchMedia(host, port, secret)
            if (media != null) {
                store.saveMedia(media)
            } else {
                // Missing media is not a reason to drop the snapshot: the
                // overlay still shows the caption and waits minWatchSec.
                store.clearMedia()
            }
        } else {
            store.clearMedia()
        }

        val syncedAt = snapshot.syncedAt.ifBlank { Instant.now().toString() }
        store.saveSession(
            PairingSession(
                host = host.trim()
                    .removePrefix("http://")
                    .removePrefix("https://")
                    .trimEnd('/'),
                port = port,
                pairingSecret = secret,
                lastSyncedAt = syncedAt,
                lastError = null,
            )
        )
        return result
    }

    fun verify(host: String, port: Int, secret: String): Boolean {
        val response = get(host, port, "/v1/health", secret, MAX_SNAPSHOT_BYTES) ?: return false
        return response.code == HttpURLConnection.HTTP_OK
    }

    private fun fetchMedia(host: String, port: Int, secret: String): ByteArray? {
        val response = get(host, port, "/v1/reminder-media", secret, MAX_MEDIA_BYTES) ?: return null
        if (response.code != HttpURLConnection.HTTP_OK) return null
        return response.bytes
    }

    private data class Response(
        val code: Int,
        val body: String = "",
        val bytes: ByteArray = ByteArray(0),
    )

    private fun get(host: String, port: Int, path: String, secret: String, limit: Int): Response? {
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL("http://$host:$port$path").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = connectTimeoutMs
                readTimeout = readTimeoutMs
                instanceFollowRedirects = false
                setRequestProperty("Authorization", "Bearer $secret")
                setRequestProperty("Accept", "application/json, */*")
                setRequestProperty("Cache-Control", "no-store")
            }
            val code = connection.responseCode
            val stream: InputStream? = if (code in 200..299) {
                connection.inputStream
            } else {
                connection.errorStream
            }
            val bytes = stream?.use { readLimited(it, limit) } ?: ByteArray(0)
            Response(
                code = code,
                body = bytes.toString(Charsets.UTF_8),
                bytes = bytes,
            )
        } catch (_: Exception) {
            null
        } finally {
            connection?.disconnect()
        }
    }

    private fun readLimited(stream: InputStream, limit: Int): ByteArray {
        val output = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        var total = 0
        while (true) {
            val read = stream.read(buffer)
            if (read <= 0) break
            total += read
            if (total > limit) {
                throw IllegalStateException("response too large")
            }
            output.write(buffer, 0, read)
        }
        return output.toByteArray()
    }

    companion object {
        const val POLL_INTERVAL_MS = 180_000L
        const val MAX_MEDIA_BYTES = 16 * 1024 * 1024
        private const val MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024
    }
}
