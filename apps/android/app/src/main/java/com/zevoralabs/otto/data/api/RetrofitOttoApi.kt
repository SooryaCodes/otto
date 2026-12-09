package com.zevoralabs.otto.data.api

import android.util.Log
import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.AnswerRequest
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.data.model.ShownText
import com.zevoralabs.otto.data.model.ApiErrorBody
import com.zevoralabs.otto.data.model.ApproveRequest
import com.zevoralabs.otto.data.model.Board
import com.zevoralabs.otto.data.model.LoginRequest
import com.zevoralabs.otto.data.model.LoginResponse
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.data.model.LotEvents
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.model.SettlementPreview
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.NewOrder
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.Order
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.RejectRequest
import com.zevoralabs.otto.data.model.User
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.model.WeighingData
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayResult
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkReceived
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NewHallmarkTrip
import com.zevoralabs.otto.data.model.NoticeShown
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.AdvanceDispute
import com.zevoralabs.otto.data.model.AssayResult
import com.zevoralabs.otto.data.model.CloseDispute
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeDetail
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Talks to the real API. Every call maps failures to [ApiException] or [OfflineException]. */
class RetrofitOttoApi(
    private val service: OttoService,
    private val json: Json = OttoJson,
) : OttoApi {

    override suspend fun login(phone: String, password: String): LoginResponse =
        call { service.login(LoginRequest(phone, password)) }

    override suspend fun me(): User = call { service.me() }

    override suspend fun demoSession(): LoginResponse = call { service.demoSession() }

    override suspend fun workshop(): Workshop = call { service.workshop() }

    override suspend fun updateWorkshop(patch: WorkshopPatch): Workshop = call { service.updateWorkshop(patch) }

    override suspend fun board(): Board = call { service.board() }

    override suspend fun parties(type: String?): List<Party> = call { service.parties(type) }

    override suspend fun createParty(party: NewParty): Party = call { service.createParty(party) }

    override suspend fun createOrder(order: NewOrder): Order = call { service.createOrder(order) }

    override suspend fun lots(status: String?, karigarId: String?): List<Lot> =
        call { service.lots(status, karigarId) }

    override suspend fun createLot(lot: NewLot): Lot = call { service.createLot(lot) }

    override suspend fun lot(id: String): Lot = call { service.lot(id) }

    override suspend fun lotEvents(id: String): LotEvents = call { service.lotEvents(id) }

    override suspend fun closeLot(id: String): Lot = call { service.closeLot(id) }

    override suspend fun postWeighing(data: WeighingData, photoJpeg: ByteArray, slipJpeg: ByteArray?): Weighing = call {
        service.postWeighing(
            WeighingMultipart.dataPart(data, json),
            WeighingMultipart.photoPart(data.clientId, photoJpeg),
            WeighingMultipart.slipPart(data.clientId, slipJpeg),
        )
    }

    override suspend fun weighing(id: String): Weighing = call { service.weighing(id) }

    override suspend fun recentWeighings(limit: Int, mine: Boolean): List<Weighing> =
        call { service.recentWeighings(limit, mine) }

    override suspend fun agentActions(status: String?): List<AgentAction> =
        call { service.agentActions(status) }

    override suspend fun approveAction(id: String, editedText: String?): AgentAction =
        call { service.approveAction(id, ApproveRequest(editedText)) }

    override suspend fun rejectAction(id: String, reason: String?): AgentAction =
        call { service.rejectAction(id, RejectRequest(reason)) }

    override suspend fun party(id: String): Party = call { service.party(id) }

    override suspend fun updateParty(id: String, patch: PartyPatch): Party = call { service.updateParty(id, patch) }

    override suspend fun awayFor(partyId: String): List<AwayPeriod> = call { service.awayFor(partyId) }

    override suspend fun proposeAway(partyId: String, away: NewAway): AwayResult = call { service.proposeAway(partyId, away) }

    override suspend fun cancelAway(partyId: String, awayId: String): AwayResult = call { service.cancelAway(partyId, awayId) }

    override suspend fun hallmarkTrips(lotId: String?): List<HallmarkTrip> = call { service.hallmarkTrips(lotId) }

    override suspend fun sendToHallmarking(trip: NewHallmarkTrip, receiptJpeg: ByteArray?): HallmarkTrip = call {
        service.sendToHallmarking(
            HallmarkMultipart.dataPart(NewHallmarkTrip.serializer(), trip, json),
            receiptJpeg?.let { HallmarkMultipart.photoPart(it) },
        )
    }

    override suspend fun hallmarkBack(tripId: String, receivedAt: String?, receiptJpeg: ByteArray?, weight: String?): HallmarkTrip = call {
        service.hallmarkBack(
            tripId,
            HallmarkMultipart.dataPart(HallmarkReceived.serializer(), HallmarkReceived(receivedAt, weight), json),
            receiptJpeg?.let { HallmarkMultipart.photoPart(it) },
        )
    }

    override suspend fun hallmarkCentres(): HallmarkCentres = call { service.hallmarkCentres() }

    override suspend fun recordMoney(entry: NewMoneyEntry): MoneyEntry = call { service.recordMoney(entry) }

    override suspend fun money(partyId: String?, status: String?): List<MoneyEntry> = call { service.money(partyId, status) }

    override suspend fun settlementPreview(partyId: String): SettlementPreview = call { service.settlementPreview(partyId) }

    override suspend fun settlements(partyId: String): List<Settlement> = call { service.settlements(partyId) }

    override suspend fun recordPayment(settlementId: String, payment: NewPayment): MoneyEntry = call { service.recordPayment(settlementId, payment) }
    override suspend fun optInWords(lang: String): ShownText = call { service.optInWords(lang) }

    override suspend fun notice(lang: String): PrivacyNoticeText = call { service.notice(lang) }

    override suspend fun noticeShown(partyId: String, channel: String): Party = call { service.noticeShown(partyId, NoticeShown(channel)) }

    override suspend fun grievances(status: String?): List<OwnerGrievance> = call { service.grievances(status) }

    override suspend fun answerGrievance(id: String, answer: String): OwnerGrievance =
        call { service.answerGrievance(id, AnswerRequest(answer)) }

    override suspend fun disputes(status: String?, lotId: String?, partyId: String?): List<Dispute> =
        call { service.disputes(status, lotId, partyId) }

    override suspend fun dispute(id: String): DisputeDetail = call { service.dispute(id) }

    override suspend fun advanceDispute(id: String, stage: String, note: String, assayCentre: String?) {
        call { service.advanceDispute(id, AdvanceDispute(stage, note, assayCentre)) }
    }

    override suspend fun recordAssay(id: String, touch: String, note: String?) {
        call { service.recordAssay(id, AssayResult(touch, note)) }
    }

    override suspend fun closeDispute(id: String, outcome: String, agreedWeight: String?, agreedTouch: String?) {
        call { service.closeDispute(id, CloseDispute(outcome, agreedWeight, agreedTouch)) }
    }

    private suspend fun <T> call(block: suspend () -> T): T {
        try {
            return block()
        } catch (e: HttpException) {
            val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull()
            val parsed = raw?.let { runCatching { json.decodeFromString(ApiErrorBody.serializer(), it) }.getOrNull() }
            Log.w(TAG, "HTTP ${e.code()} ${parsed?.error?.code ?: ""}")
            throw ApiException(
                httpStatus = e.code(),
                code = parsed?.error?.code ?: "HTTP_${e.code()}",
                message = parsed?.error?.message ?: e.message(),
                details = parsed?.error?.details,
            )
        } catch (e: SerializationException) {
            Log.e(TAG, "Response did not match the contract", e)
            throw ApiException(0, "BAD_RESPONSE", e.message ?: "Response did not match the contract")
        } catch (e: IOException) {
            Log.i(TAG, "Offline: ${e.javaClass.simpleName} ${e.message}")
            throw OfflineException(e)
        }
    }

    companion object {
        private const val TAG = "OttoApi"

        /** "http://10.0.2.2:3000/v1" -> "http://10.0.2.2:3000/v1/" (Retrofit needs the slash). */
        fun normaliseBaseUrl(url: String): String {
            val trimmed = url.trim()
            return if (trimmed.endsWith("/")) trimmed else "$trimmed/"
        }

        fun create(
            baseUrl: String,
            token: () -> String?,
            debugLogging: Boolean,
            json: Json = OttoJson,
        ): RetrofitOttoApi {
            val auth = Interceptor { chain ->
                val request = chain.request()
                val bearer = token()
                chain.proceed(
                    if (bearer.isNullOrBlank()) request
                    else request.newBuilder().header("Authorization", "Bearer $bearer").build(),
                )
            }
            val logging = HttpLoggingInterceptor { Log.d(TAG, it) }.apply {
                // Headers only: never log photo bytes or tokens' payloads at body level.
                level = if (debugLogging) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
            }
            val client = OkHttpClient.Builder()
                .addInterceptor(auth)
                .addInterceptor(logging)
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .writeTimeout(60, TimeUnit.SECONDS)
                .build()
            val retrofit = Retrofit.Builder()
                .baseUrl(normaliseBaseUrl(baseUrl))
                .client(client)
                .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
                .build()
            return RetrofitOttoApi(retrofit.create(OttoService::class.java), json)
        }
    }
}
