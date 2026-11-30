package com.zevoralabs.otto.data.queue

import android.util.Log
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OfflineException
import com.zevoralabs.otto.data.local.QueueDao
import com.zevoralabs.otto.data.local.QueuedWeighing
import com.zevoralabs.otto.data.model.Weighing
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Storage the queue needs. Room in the app ([RoomQueueStore]), a list in tests. */
interface QueueStore {
    suspend fun insert(item: QueuedWeighing): Long
    suspend fun nextWaiting(): QueuedWeighing?
    suspend fun markSent(seq: Long, weighingId: String, resultJson: String)
    suspend fun markRetry(seq: Long, error: String)
    suspend fun markFailed(seq: Long, error: String)

    /** Removes every row, sent or not, and returns what was removed (for its photo files). */
    suspend fun deleteAll(): List<QueuedWeighing>
}

class RoomQueueStore(private val dao: QueueDao) : QueueStore {
    override suspend fun insert(item: QueuedWeighing): Long = dao.insert(item)
    override suspend fun nextWaiting(): QueuedWeighing? = dao.nextWaiting()
    override suspend fun markSent(seq: Long, weighingId: String, resultJson: String) =
        dao.markSent(seq, weighingId, resultJson)
    override suspend fun markRetry(seq: Long, error: String) = dao.markRetry(seq, error)
    override suspend fun markFailed(seq: Long, error: String) = dao.markFailed(seq, error)
    override suspend fun deleteAll(): List<QueuedWeighing> = dao.all().also { dao.deleteAll() }
}

/** What happened when one queued weighing was sent. */
sealed interface SendOutcome {
    /** The API answered with a Weighing. A blocked weighing is still a successful send. */
    data class Sent(val weighing: Weighing) : SendOutcome

    /** Could not reach the API, or it had a temporary problem. Keep the item and its order. */
    data class RetryLater(val reason: String) : SendOutcome

    /** The API refused the request itself; sending it again will not help. */
    data class Rejected(val reason: String) : SendOutcome

    companion object {
        /** Sorts a failure into retry or reject. Unknown failures retry: losing a weighing is worse. */
        fun fromFailure(error: Throwable): SendOutcome = when (error) {
            is OfflineException -> RetryLater("offline")
            is ApiException -> when {
                error.httpStatus == 0 -> RetryLater(error.code)
                error.httpStatus == 401 || error.httpStatus == 403 -> RetryLater(error.code)
                error.httpStatus == 408 || error.httpStatus == 429 -> RetryLater(error.code)
                error.httpStatus >= 500 -> RetryLater(error.code)
                else -> Rejected("${error.code}: ${error.message}")
            }
            else -> RetryLater(error.javaClass.simpleName)
        }
    }
}

fun interface WeighingSender {
    suspend fun send(item: QueuedWeighing): SendOutcome
}

sealed interface DrainResult {
    val sent: Int
    val failed: Int

    /** Nothing is waiting any more. */
    data class Done(override val sent: Int, override val failed: Int) : DrainResult

    /** Stopped at the oldest waiting item so later ones never overtake it. Try again later. */
    data class RetryLater(override val sent: Int, override val failed: Int, val reason: String) : DrainResult
}

/**
 * The offline queue. Weighings are sent strictly in the order they were taken: if the oldest
 * waiting one cannot be sent, nothing after it is sent either. Every send of an item uses the
 * same `clientId`, so a retry after a lost response returns the first result, never a duplicate.
 * One drain runs at a time (the screen and the background worker share this lock).
 */
class WeighingQueue(
    private val store: QueueStore,
    private val sender: WeighingSender,
    private val encodeResult: (Weighing) -> String,
) {
    private val lock = Mutex()

    suspend fun enqueue(item: QueuedWeighing): Long {
        val seq = store.insert(item.copy(seq = 0))
        Log.d(TAG, "Queued ${item.clientId} as #$seq (${item.direction}/${item.kind})")
        return seq
    }

    suspend fun drain(maxItems: Int = 100): DrainResult = lock.withLock {
        var sent = 0
        var failed = 0
        repeat(maxItems) {
            val next = store.nextWaiting() ?: return@withLock DrainResult.Done(sent, failed)
            val outcome = try {
                sender.send(next)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                SendOutcome.fromFailure(e)
            }
            when (outcome) {
                is SendOutcome.Sent -> {
                    store.markSent(next.seq, outcome.weighing.id, encodeResult(outcome.weighing))
                    sent++
                    Log.i(TAG, "Sent #${next.seq} ${next.clientId}: ${outcome.weighing.status}")
                }
                is SendOutcome.RetryLater -> {
                    store.markRetry(next.seq, outcome.reason)
                    Log.i(TAG, "Holding #${next.seq} and everything after it: ${outcome.reason}")
                    return@withLock DrainResult.RetryLater(sent, failed, outcome.reason)
                }
                is SendOutcome.Rejected -> {
                    store.markFailed(next.seq, outcome.reason)
                    failed++
                    Log.w(TAG, "API refused #${next.seq} ${next.clientId}: ${outcome.reason}")
                }
            }
        }
        DrainResult.RetryLater(sent, failed, "batch limit")
    }

    /**
     * Empties the queue under the same lock as [drain], so nothing is half sent while it goes.
     * Only for switching between sample data and a real server: those weighings belong to the other API.
     */
    suspend fun clear(): List<QueuedWeighing> = lock.withLock {
        store.deleteAll().also { Log.i(TAG, "Cleared ${it.size} weighings from the queue") }
    }

    private companion object {
        const val TAG = "OttoQueue"
    }
}
