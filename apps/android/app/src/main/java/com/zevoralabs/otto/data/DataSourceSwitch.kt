package com.zevoralabs.otto.data

import android.util.Log
import com.zevoralabs.otto.data.local.CacheDao
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.queue.WeighingQueue
import java.io.File

/** The settings a switch touches. [com.zevoralabs.otto.data.settings.SettingsStore] in the app, a fake in tests. */
interface SourceSettings {
    val usingFake: Boolean
    suspend fun setUseFake(value: Boolean)

    /** Signs out and forgets the cached workshop (name and scale). */
    suspend fun forgetSession()
}

/**
 * Moves the app between sample data (the in-memory fake API) and a real server. Everything on the
 * phone that belongs to the other side goes first: queued weighings and their photos (they were
 * made against the other API, and their lots do not exist on this one), cached lists, the cached
 * workshop, the session (a sample token means nothing to a real server) and the fake's own data.
 * Nothing from the sample can then show against a real server, or the other way round.
 */
class DataSourceSwitch(
    private val settings: SourceSettings,
    private val queue: WeighingQueue,
    private val cache: CacheDao,
    private val cancelSending: () -> Unit,
    private val resetFake: () -> Unit,
    private val deleteFile: (String) -> Unit = { File(it).delete() },
) {
    /** What a switch removed from this phone. */
    data class Cleared(val weighings: Int, val waiting: Int)

    /** Null when [useFake] is already the source in use: nothing is cleared then. */
    suspend fun switchTo(useFake: Boolean): Cleared? {
        if (useFake == settings.usingFake) return null
        // Stop the background sender before emptying its queue; the queue lock covers a send in flight.
        cancelSending()
        val removed = queue.clear()
        removed.forEach { runCatching { deleteFile(it.photoPath) }; it.slipPath?.let { slip -> runCatching { deleteFile(slip) } } }
        cache.clear()
        settings.forgetSession()
        resetFake()
        settings.setUseFake(useFake)
        val cleared = Cleared(weighings = removed.size, waiting = removed.count { it.state == QueueState.WAITING })
        Log.i(TAG, "Switched to ${if (useFake) "sample data" else "the real API"}; cleared $cleared")
        return cleared
    }

    private companion object {
        const val TAG = "OttoSource"
    }
}
