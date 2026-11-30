package com.zevoralabs.otto.data.queue

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OfflineException
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.local.QueuedWeighing
import com.zevoralabs.otto.data.model.Check
import com.zevoralabs.otto.data.model.Weighing
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

/** An in-memory [QueueStore] that behaves like the Room DAO. */
private class ListStore : QueueStore {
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

    fun state(clientId: String) = rows.single { it.clientId == clientId }.state
}

/** A sender that records every clientId it was asked to send and fails on demand. */
private class ScriptedSender : WeighingSender {
    val sent = mutableListOf<String>()
    val failures = mutableMapOf<String, ArrayDeque<Throwable>>()

    fun failNext(clientId: String, vararg errors: Throwable) {
        failures.getOrPut(clientId) { ArrayDeque() }.addAll(errors)
    }

    override suspend fun send(item: QueuedWeighing): SendOutcome {
        sent += item.clientId
        failures[item.clientId]?.removeFirstOrNull()?.let { throw it }
        return SendOutcome.Sent(
            Weighing(id = "w-${item.clientId}", lotId = item.lotId, direction = item.direction, kind = item.kind, status = "pending", check = Check(true)),
        )
    }
}

private fun item(clientId: String) = QueuedWeighing(
    clientId = clientId,
    lotId = "l-14",
    lotLabel = "14 · gold chain",
    partyName = "Ravi",
    direction = "issue",
    kind = "metal",
    phoneReading = "62.000",
    photoHash = "hash-$clientId",
    capturedAt = "2026-11-30T10:15:00+05:30",
    photoPath = "/tmp/$clientId.jpg",
    createdAtMillis = 0,
)

class WeighingQueueTest {
    private val store = ListStore()
    private val sender = ScriptedSender()
    private val queue = WeighingQueue(store, sender) { "{\"id\":\"${it.id}\"}" }

    @Test
    fun `sends waiting weighings in the order they were taken`() = runTest {
        listOf("a", "b", "c").forEach { queue.enqueue(item(it)) }

        val result = queue.drain()

        assertEquals(DrainResult.Done(sent = 3, failed = 0), result)
        assertEquals(listOf("a", "b", "c"), sender.sent)
        assertTrue(store.rows.all { it.state == QueueState.SENT })
        assertEquals("w-b", store.rows[1].weighingId)
    }

    @Test
    fun `a weighing that cannot be sent holds back everything after it`() = runTest {
        listOf("a", "b", "c").forEach { queue.enqueue(item(it)) }
        sender.failNext("b", OfflineException(IOException("no network")))

        val first = queue.drain()

        assertTrue(first is DrainResult.RetryLater)
        assertEquals(listOf("a", "b"), sender.sent)
        assertEquals(QueueState.SENT, store.state("a"))
        assertEquals(QueueState.WAITING, store.state("b"))
        assertEquals(QueueState.WAITING, store.state("c"))
        assertEquals(1, store.rows.single { it.clientId == "b" }.attempts)
    }

    @Test
    fun `a retry sends the same clientId again, then carries on in order`() = runTest {
        listOf("a", "b", "c").forEach { queue.enqueue(item(it)) }
        sender.failNext("b", OfflineException(IOException("timeout")), ApiException(503, "UNAVAILABLE", "busy"))

        queue.drain() // a sent, b offline
        queue.drain() // b gets a 503, still waiting
        val last = queue.drain() // b and c go

        assertEquals(DrainResult.Done(sent = 2, failed = 0), last)
        assertEquals(listOf("a", "b", "b", "b", "c"), sender.sent)
        assertEquals(3, store.rows.single { it.clientId == "b" }.attempts)
        assertTrue(store.rows.all { it.state == QueueState.SENT })
    }

    @Test
    fun `a request the API refuses is marked failed and does not block the queue`() = runTest {
        listOf("a", "b").forEach { queue.enqueue(item(it)) }
        sender.failNext("a", ApiException(404, "LOT_NOT_FOUND", "No lot with this id."))

        val result = queue.drain()

        assertEquals(DrainResult.Done(sent = 1, failed = 1), result)
        assertEquals(QueueState.FAILED, store.state("a"))
        assertEquals(QueueState.SENT, store.state("b"))
        assertTrue(store.rows.first().lastError!!.contains("LOT_NOT_FOUND"))
    }

    @Test
    fun `server errors, rate limits and expired sign-ins are retried, not dropped`() {
        assertTrue(SendOutcome.fromFailure(ApiException(500, "X", "")) is SendOutcome.RetryLater)
        assertTrue(SendOutcome.fromFailure(ApiException(429, "X", "")) is SendOutcome.RetryLater)
        assertTrue(SendOutcome.fromFailure(ApiException(401, "X", "")) is SendOutcome.RetryLater)
        assertTrue(SendOutcome.fromFailure(ApiException(0, "BAD_RESPONSE", "")) is SendOutcome.RetryLater)
        assertTrue(SendOutcome.fromFailure(IllegalStateException()) is SendOutcome.RetryLater)
        assertTrue(SendOutcome.fromFailure(ApiException(400, "VALIDATION", "")) is SendOutcome.Rejected)
    }

    @Test
    fun `two drains at once never send the same weighing twice`() = runTest {
        listOf("a", "b", "c", "d").forEach { queue.enqueue(item(it)) }

        listOf(async { queue.drain() }, async { queue.drain() }).awaitAll()

        assertEquals(listOf("a", "b", "c", "d"), sender.sent)
    }

    @Test
    fun `an empty queue is done straight away`() = runTest {
        assertEquals(DrainResult.Done(0, 0), queue.drain())
        assertTrue(sender.sent.isEmpty())
    }
}
