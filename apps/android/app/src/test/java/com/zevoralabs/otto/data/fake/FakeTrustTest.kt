package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.GrievanceState
import com.zevoralabs.otto.data.model.GrievanceVia
import com.zevoralabs.otto.data.model.GuardianStatus
import com.zevoralabs.otto.data.model.NewGuardian
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.OptInChoice
import com.zevoralabs.otto.data.model.OptInStatus
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.Terms
import com.zevoralabs.otto.data.settings.FakeScenario
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.nio.file.Files

/** The fake plays the API's part for the trust batch: opt-in words, guardians and complaints. */
class FakeTrustTest {
    private fun fake() = FakeOttoApi(
        photoDir = Files.createTempDirectory("fake-photos").toFile(),
        scenario = { FakeScenario.PASS },
        latencyMs = 0,
    )

    private val terms = Terms(100, 35_000, 14, "shop", 250, 916)

    @Test
    fun `opt-in words hash the same as the domain's optInWords for Sample Gold Works`() {
        // From packages/domain: optInWords(lang, 'Sample Gold Works').sha256
        val domain = mapOf(
            "en" to "0e1645e6ad87b5ff6d710d0ba186f92430e8d93570dacdde15e37c9a8efa5f72",
            "ml" to "9e4f9d578ebd5f1023c1492284a9401527dbedabc3396007abd632cfe50624b5",
            "hi" to "c8ee7cdef7c36297f740334cee468593ad2011be14afe0f7ccb7453557f5b1a8",
            "bn" to "d155f5028f56e30083e6fa5323df002b2838ed94b13fe796e0257de54f20da13",
            "ta" to "610c406763849306187c6cbc9510eb67b598fa63d0854451f92331ce4f14214b",
        )
        domain.forEach { (lang, sha) ->
            val words = FakeOptInWords.words(lang, "Sample Gold Works")
            assertEquals(lang, sha, words.sha256)
            assertEquals("whatsapp-2026-12-01", words.version)
            assertEquals(lang, words.lang)
        }
        assertTrue(FakeOptInWords.words("en", "Sample Gold Works").text.startsWith("Sample Gold Works will send you WhatsApp messages"))
    }

    @Test
    fun `the fake answers with words for its own workshop in the asked language`() = runTest {
        val api = fake()
        val words = api.optInWords("bn")
        assertEquals("bn", words.lang)
        assertTrue(words.text.startsWith(api.workshop().name))
    }

    @Test
    fun `answering the open complaint stops its clock and takes it off the open list`() = runTest {
        val api = fake()
        val open = api.grievances(GrievanceState.OPEN)
        val biswajit = open.single()
        assertEquals("Biswajit", biswajit.party!!.name)
        assertEquals(GrievanceVia.WHATSAPP, biswajit.via)
        assertEquals(80, biswajit.daysLeft)
        assertFalse(biswajit.overdue)
        assertEquals(1, api.grievances(GrievanceState.ANSWERED).size)

        val answered = api.answerGrievance(biswajit.id, "  Checked the photo with you. The weight was right.  ")

        assertEquals(GrievanceState.ANSWERED, answered.status)
        assertEquals(GrievanceState.ANSWERED, answered.state)
        assertEquals("Checked the photo with you. The weight was right.", answered.answer)
        assertNotNull(answered.answeredAt)
        assertFalse(answered.answeredLate)
        assertTrue(api.grievances(GrievanceState.OPEN).isEmpty())
        assertEquals(2, api.grievances(GrievanceState.ANSWERED).size)
    }

    @Test
    fun `an answer must be 2 to 1000 characters and only one is taken`() = runTest {
        val api = fake()
        val id = api.grievances(GrievanceState.OPEN).single().id
        expectError(400) { api.answerGrievance(id, " x ") }
        expectError(400) { api.answerGrievance(id, "a".repeat(1001)) }
        api.answerGrievance(id, "OK")
        expectError(409) { api.answerGrievance(id, "Again") }
        expectError(404) { api.answerGrievance("nope", "Hello") }
    }

    @Test
    fun `Rahul is under 18 and his guardian has not said OK`() = runTest {
        val rahul = fake().parties().single { it.name == "Rahul" }
        assertTrue(rahul.under18)
        assertEquals("+911000000006", rahul.whatsapp)
        assertEquals("Tapan", rahul.guardian!!.name)
        assertEquals("+911000000007", rahul.guardian.whatsapp)
        assertEquals(GuardianStatus.PENDING, rahul.guardian.status)
    }

    @Test
    fun `no lot can be opened for Rahul until his guardian says OK`() = runTest {
        val api = fake()
        try {
            api.createLot(NewLot(karigarId = "p-rahul", item = "ring", metal = "gold", purityPpt = 916))
            fail("expected GUARDIAN_PENDING")
        } catch (e: ApiException) {
            assertEquals(403, e.httpStatus)
            assertEquals("GUARDIAN_PENDING", e.code)
        }
    }

    @Test
    fun `sample people have opt-in, except one`() = runTest {
        val adults = fake().parties().filter { !it.under18 }
        assertEquals(1, adults.count { it.whatsappOptIn.status == OptInStatus.NONE })
        assertTrue(adults.all { it.notice.version == it.notice.current })
        // Placeholder numbers are not shared between people.
        val numbers = fake().parties().map { it.whatsapp }
        assertEquals(numbers.size, numbers.toSet().size)
    }

    @Test
    fun `adding someone under 18 needs a guardian and starts pending`() = runTest {
        val api = fake()
        expectError(400) { api.createParty(NewParty("Asha", PartyType.KARIGAR, "ml", "+911000000009", terms, under18 = true)) }
        expectError(400) {
            api.createParty(
                NewParty("Asha", PartyType.KARIGAR, "ml", "+911000000009", terms, under18 = true, guardian = NewGuardian("Mini", "+91 1000000009")),
            )
        }
        val created = api.createParty(
            NewParty(
                "Asha", PartyType.KARIGAR, "ml", "+911000000009", terms,
                under18 = true,
                guardian = NewGuardian("Mini", "+911000000010", OptInChoice(OptInChannel.PAPER)),
                optIn = OptInChoice(OptInChannel.IN_PERSON),
            ),
        )
        assertTrue(created.under18)
        assertEquals(GuardianStatus.PENDING, created.guardian!!.status)
        assertEquals(OptInStatus.IN, created.guardian.optIn)
        assertEquals(OptInStatus.IN, created.whatsappOptIn.status)
        assertEquals(OptInChannel.IN_PERSON, created.whatsappOptIn.channel)
    }

    private suspend fun expectError(status: Int, block: suspend () -> Unit) {
        try {
            block()
            fail("expected ApiException $status")
        } catch (e: ApiException) {
            assertEquals(status, e.httpStatus)
        }
    }
}
