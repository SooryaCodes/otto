package com.zevoralabs.otto.data

import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.model.LotRef
import com.zevoralabs.otto.data.model.PartyRef
import com.zevoralabs.otto.data.model.Weighing
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RecentWeighingsTest {
    private fun server(id: String, weight: String, status: String, at: String) = Weighing(
        id = id,
        lotId = "lot_1",
        direction = "issue",
        kind = "piece",
        weight = weight,
        status = status,
        photoUrl = "http://localhost:4000/v1/files/$id.svg",
        createdAt = at,
        lot = LotRef("lot_1", "L1", "Bridal necklace"),
        karigar = PartyRef("pty_1", "Biswajit"),
    )

    private fun local(clientId: String, state: String, at: Long, sentAs: Weighing? = null) = LocalWeighing(
        clientId = clientId,
        lotId = "lot_2",
        lotLabel = "L2 · ring",
        partyName = "Ravi",
        direction = "return",
        kind = "piece",
        photoPath = "/photos/$clientId.jpg",
        queueState = state,
        lastError = null,
        weighing = sentAs,
        createdAtMillis = at,
    )

    @Test
    fun `weighings still on the phone come first, then the API's list in its own order`() {
        val api = listOf(
            server("w-3", "62.000", "pending", "2026-11-30T10:00:00Z"),
            server("w-1", "50.120", "locked", "2026-11-29T10:00:00Z"),
        )
        val phone = listOf(
            local("c-old", QueueState.WAITING, at = 100),
            local("c-new", QueueState.WAITING, at = 200),
            local("c-refused", QueueState.FAILED, at = 150),
        )

        val merged = RecentWeighings.merge(api, phone)

        assertEquals(listOf("c-new", "c-refused", "c-old", "w-3", "w-1"), merged.map { it.key })
        val waiting = merged.first()
        assertEquals(QueueState.WAITING, waiting.queueState)
        assertNull("no weight until the API answers", waiting.weight)
        assertEquals("Ravi", waiting.partyName)
        val fromApi = merged[3]
        assertNull(fromApi.queueState)
        assertEquals("62.000", fromApi.weight)
        assertEquals("pending", fromApi.status)
        assertEquals("Biswajit", fromApi.partyName)
    }

    @Test
    fun `a weighing this phone sent shows once, as the API has it, with the phone's photo`() {
        val sentResult = server("w-3", "62.000", "pending", "2026-11-30T10:00:00Z")
        val api = listOf(server("w-3", "62.000", "locked", "2026-11-30T10:00:00Z"))
        val phone = listOf(local("c-1", QueueState.SENT, at = 100, sentAs = sentResult))

        val merged = RecentWeighings.merge(api, phone)

        assertEquals(1, merged.size)
        assertEquals("w-3", merged.single().key)
        assertEquals("locked", merged.single().status)
        assertEquals("/photos/c-1.jpg", merged.single().localPhotoPath)
    }

    @Test
    fun `the list stops at the limit`() {
        val api = (1..30).map { server("w-$it", "1.000", "locked", "2026-11-30T10:00:00Z") }
        assertEquals(20, RecentWeighings.merge(api, emptyList()).size)
        assertEquals(5, RecentWeighings.merge(api, emptyList(), limit = 5).size)
    }
}
