package com.zevoralabs.otto.data.queue

import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.local.QueuedWeighing

/** An in-memory [QueueStore] that behaves like the Room DAO. Shared by the queue and switch tests. */
internal class ListStore : QueueStore {
    val rows = mutableListOf<QueuedWeighing>()
    private var nextSeq = 1L

    override suspend fun insert(item: QueuedWeighing): Long {
        require(rows.none { it.clientId == item.clientId }) { "clientId must be unique" }
        val seq = nextSeq++
        rows += item.copy(seq = seq)
        return seq
    }

    override suspend fun nextWaiting() = rows.filter { it.state == QueueState.WAITING }.minByOrNull { it.seq }

    private fun update(seq: Long, change: (QueuedWeighing) -> QueuedWeighing) {
        val i = rows.indexOfFirst { it.seq == seq }
        rows[i] = change(rows[i])
    }

    override suspend fun markSent(seq: Long, weighingId: String, resultJson: String) =
        update(seq) { it.copy(state = QueueState.SENT, weighingId = weighingId, resultJson = resultJson, attempts = it.attempts + 1) }

    override suspend fun markRetry(seq: Long, error: String) =
        update(seq) { it.copy(attempts = it.attempts + 1, lastError = error) }

    override suspend fun markFailed(seq: Long, error: String) =
        update(seq) { it.copy(state = QueueState.FAILED, attempts = it.attempts + 1, lastError = error) }

    override suspend fun deleteAll(): List<QueuedWeighing> = rows.toList().also { rows.clear() }

    fun state(clientId: String) = rows.single { it.clientId == clientId }.state
}
