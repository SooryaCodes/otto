package com.zevoralabs.otto.data

import com.zevoralabs.otto.data.local.CacheDao
import com.zevoralabs.otto.data.local.CacheEntry
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.local.QueuedWeighing
import com.zevoralabs.otto.data.queue.ListStore
import com.zevoralabs.otto.data.queue.SendOutcome
import com.zevoralabs.otto.data.queue.WeighingQueue
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class FakeSettings(var fake: Boolean, var signedIn: Boolean = true, var workshopName: String = "Golden Hands Works") : SourceSettings {
    val log = mutableListOf<String>()
    override val usingFake: Boolean get() = fake
    override suspend fun setUseFake(value: Boolean) {
        log += "setUseFake($value)"
        fake = value
    }
    override suspend fun forgetSession() {
        log += "forgetSession"
        signedIn = false
        workshopName = ""
    }
}

private class MapCache : CacheDao {
    val entries = mutableMapOf<String, CacheEntry>()
    override suspend fun put(entry: CacheEntry) { entries[entry.key] = entry }
    override suspend fun get(key: String): CacheEntry? = entries[key]
    override suspend fun clear() = entries.clear()
}

private fun queued(clientId: String) = QueuedWeighing(
    clientId = clientId,
    lotId = "l-16",
    lotLabel = "16 · bangles, pair",
    partyName = "Biswajit",
    direction = "issue",
    kind = "metal",
    phoneReading = "62.000",
    photoHash = "hash-$clientId",
    capturedAt = "2026-11-30T10:15:00+05:30",
    photoPath = "/photos/$clientId.jpg",
    createdAtMillis = 0,
)

class DataSourceSwitchTest {
    private val store = ListStore()
    private val queue = WeighingQueue(store, { SendOutcome.RetryLater("offline") }) { "{}" }
    private val cache = MapCache()
    private val deleted = mutableListOf<String>()
    private var cancelled = 0
    private var fakeResets = 0

    private fun switch(settings: FakeSettings) = DataSourceSwitch(
        settings = settings,
        queue = queue,
        cache = cache,
        cancelSending = { cancelled++ },
        resetFake = { fakeResets++ },
        deleteFile = { deleted += it },
    )

    @Test
    fun `switching from sample data to the real API clears everything the sample left on the phone`() = runTest {
        val settings = FakeSettings(fake = true)
        listOf("a", "b", "c").forEach { queue.enqueue(queued(it)) }
        store.markSent(1, "w-1", "{}") // one was sent to the fake, two still waiting
        cache.put(CacheEntry("board", "{}", 1))
        cache.put(CacheEntry("weighings:recent", "[]", 1))
        cache.put(CacheEntry("workshop", "{}", 1))

        val cleared = switch(settings).switchTo(useFake = false)

        assertEquals(DataSourceSwitch.Cleared(weighings = 3, waiting = 2), cleared)
        assertTrue("queue emptied", store.rows.isEmpty())
        assertEquals(listOf("/photos/a.jpg", "/photos/b.jpg", "/photos/c.jpg"), deleted)
        assertTrue("cached lists cleared", cache.entries.isEmpty())
        assertFalse("signed out: a sample token means nothing to a real server", settings.signedIn)
        assertEquals("", settings.workshopName)
        assertEquals(1, fakeResets)
        assertEquals(1, cancelled)
        assertFalse(settings.fake)
        // The flag flips last, after everything from the sample is gone.
        assertEquals(listOf("forgetSession", "setUseFake(false)"), settings.log)
        assertNull("nothing left to send to the real server", store.nextWaiting())
    }

    @Test
    fun `choosing the source already in use clears nothing`() = runTest {
        val settings = FakeSettings(fake = false)
        queue.enqueue(queued("real-1"))
        cache.put(CacheEntry("board", "{}", 1))

        val cleared = switch(settings).switchTo(useFake = false)

        assertNull(cleared)
        assertEquals(QueueState.WAITING, store.state("real-1"))
        assertEquals(1, cache.entries.size)
        assertTrue(settings.signedIn)
        assertEquals(0, cancelled)
        assertEquals(0, fakeResets)
        assertTrue(settings.log.isEmpty())
    }

    @Test
    fun `switching to sample data clears the real server's copies too and reports what was waiting`() = runTest {
        val settings = FakeSettings(fake = false)
        queue.enqueue(queued("real-1"))
        cache.put(CacheEntry("lots:open", "[]", 1))

        val cleared = switch(settings).switchTo(useFake = true)

        assertEquals(DataSourceSwitch.Cleared(weighings = 1, waiting = 1), cleared)
        assertTrue(store.rows.isEmpty())
        assertTrue(cache.entries.isEmpty())
        assertTrue(settings.fake)
    }
}
