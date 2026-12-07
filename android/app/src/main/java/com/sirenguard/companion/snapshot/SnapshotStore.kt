package com.sirenguard.companion.snapshot

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * App-private persistence for the last successful snapshot, the pairing
 * session and the reminder media file. Nothing here is public storage.
 */
class SnapshotStore(context: Context) {

    private val root: File = context.filesDir
    private val snapshotFile = File(root, SNAPSHOT_FILE)
    private val sessionFile = File(root, SESSION_FILE)
    private val mediaDir = File(root, MEDIA_DIR)

    @Synchronized
    fun readSnapshot(): Snapshot? {
        if (!snapshotFile.isFile) return null
        val parsed = runCatching { Snapshot.fromJson(snapshotFile.readText()) }.getOrNull()
        return if (parsed?.schemaVersion == Snapshot.SCHEMA_VERSION) parsed else null
    }

    /**
     * Persist only a v1 snapshot. An unknown major schema version is rejected
     * so the phone keeps the previous snapshot instead of inventing lists.
     */
    @Synchronized
    fun saveSnapshotJson(json: String): Snapshot? {
        val parsed = runCatching { Snapshot.fromJson(json) }.getOrNull() ?: return null
        if (parsed.schemaVersion != Snapshot.SCHEMA_VERSION) {
            return null
        }
        val stored = writeAtomic(snapshotFile, parsed.toJson().toString())
        return if (stored) parsed else null
    }

    @Synchronized
    fun saveSnapshot(snapshot: Snapshot): Boolean {
        if (snapshot.schemaVersion != Snapshot.SCHEMA_VERSION) {
            return false
        }
        return writeAtomic(snapshotFile, snapshot.toJson().toString())
    }

    @Synchronized
    fun readSession(): PairingSession? {
        if (!sessionFile.isFile) return null
        return runCatching {
            PairingSession.fromJson(JSONObject(sessionFile.readText()))
        }.getOrNull()
    }

    @Synchronized
    fun saveSession(session: PairingSession): Boolean {
        return writeAtomic(sessionFile, session.toJson().toString())
    }

    @Synchronized
    fun updateLastError(message: String?) {
        val current = readSession() ?: return
        saveSession(current.copy(lastError = message))
    }

    @Synchronized
    fun updateLastSynced(syncedAt: String) {
        val current = readSession() ?: return
        saveSession(current.copy(lastSyncedAt = syncedAt, lastError = null))
    }

    @Synchronized
    fun mediaFile(): File = File(mediaDir, MEDIA_FILE)

    @Synchronized
    fun hasMediaFile(): Boolean = mediaFile().isFile && mediaFile().length() > 0

    @Synchronized
    fun saveMedia(bytes: ByteArray): Boolean {
        if (bytes.isEmpty()) return false
        mediaDir.mkdirs()
        return writeAtomic(mediaFile(), bytes)
    }

    @Synchronized
    fun clearMedia() {
        if (mediaDir.isDirectory) {
            mediaDir.listFiles()?.forEach { it.delete() }
        }
    }

    @Synchronized
    fun isPaired(): Boolean = readSession() != null

    /**
     * Forget pairing: clear session, snapshot and media. The Mac is untouched.
     */
    @Synchronized
    fun forgetPairing() {
        snapshotFile.delete()
        sessionFile.delete()
        clearMedia()
    }

    private fun writeAtomic(target: File, text: String): Boolean =
        writeAtomic(target, text.toByteArray(Charsets.UTF_8))

    private fun writeAtomic(target: File, bytes: ByteArray): Boolean {
        return runCatching {
            target.parentFile?.mkdirs()
            val temp = File(target.parentFile, "${target.name}.tmp")
            temp.writeBytes(bytes)
            if (target.exists()) {
                target.delete()
            }
            temp.renameTo(target)
        }.getOrDefault(false)
    }

    companion object {
        const val SNAPSHOT_FILE = "snapshot.json"
        const val SESSION_FILE = "pairing-session.json"
        const val MEDIA_DIR = "reminder-media"
        const val MEDIA_FILE = "reminder.bin"
    }
}
