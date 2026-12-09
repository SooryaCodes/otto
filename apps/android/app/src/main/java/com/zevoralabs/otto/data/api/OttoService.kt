package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.AgentAction
import com.zevoralabs.otto.data.model.AnswerRequest
import com.zevoralabs.otto.data.model.OwnerGrievance
import com.zevoralabs.otto.data.model.ShownText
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
import com.zevoralabs.otto.data.model.Workshop
import com.zevoralabs.otto.data.model.WorkshopPatch
import com.zevoralabs.otto.data.model.AwayPeriod
import com.zevoralabs.otto.data.model.AwayResult
import com.zevoralabs.otto.data.model.HallmarkCentres
import com.zevoralabs.otto.data.model.HallmarkTrip
import com.zevoralabs.otto.data.model.NewAway
import com.zevoralabs.otto.data.model.NoticeShown
import com.zevoralabs.otto.data.model.PartyPatch
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.AdvanceDispute
import com.zevoralabs.otto.data.model.AssayResult
import com.zevoralabs.otto.data.model.CloseDispute
import com.zevoralabs.otto.data.model.Dispute
import com.zevoralabs.otto.data.model.DisputeDetail
import okhttp3.MultipartBody
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * Retrofit description of API.md v1. Paths are relative to the base URL, which ends in `/v1/`.
 */
interface OttoService {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): LoginResponse

    @GET("auth/me")
    suspend fun me(): User

    @POST("demo/session")
    suspend fun demoSession(): LoginResponse

    @GET("workshop")
    suspend fun workshop(): Workshop

    @PATCH("workshop")
    suspend fun updateWorkshop(@Body body: WorkshopPatch): Workshop

    @GET("board")
    suspend fun board(): Board

    @GET("parties")
    suspend fun parties(@Query("type") type: String?): List<Party>

    @POST("parties")
    suspend fun createParty(@Body body: NewParty): Party

    @POST("orders")
    suspend fun createOrder(@Body body: NewOrder): Order

    @GET("lots")
    suspend fun lots(@Query("status") status: String?, @Query("karigarId") karigarId: String?): List<Lot>

    @POST("lots")
    suspend fun createLot(@Body body: NewLot): Lot

    @GET("lots/{id}")
    suspend fun lot(@Path("id") id: String): Lot

    @GET("lots/{id}/events")
    suspend fun lotEvents(@Path("id") id: String): LotEvents

    @POST("lots/{id}/close")
    suspend fun closeLot(@Path("id") id: String): Lot

    /** multipart: `data` (JSON) first so the server has it before the file, then `photo` (JPEG). */
    @Multipart
    @POST("weighings")
    suspend fun postWeighing(@Part data: MultipartBody.Part, @Part photo: MultipartBody.Part, @Part slip: MultipartBody.Part? = null): Weighing

    @GET("weighings/{id}")
    suspend fun weighing(@Path("id") id: String): Weighing

    @GET("weighings")
    suspend fun recentWeighings(@Query("limit") limit: Int, @Query("mine") mine: Boolean): List<Weighing>

    @GET("agent/actions")
    suspend fun agentActions(@Query("status") status: String?): List<AgentAction>

    @POST("agent/actions/{id}/approve")
    suspend fun approveAction(@Path("id") id: String, @Body body: ApproveRequest): AgentAction

    @POST("agent/actions/{id}/reject")
    suspend fun rejectAction(@Path("id") id: String, @Body body: RejectRequest): AgentAction

    @GET("parties/{id}")
    suspend fun party(@Path("id") id: String): Party

    @PATCH("parties/{id}")
    suspend fun updateParty(@Path("id") id: String, @Body body: PartyPatch): Party

    @GET("parties/{id}/away")
    suspend fun awayFor(@Path("id") partyId: String): List<AwayPeriod>

    @POST("parties/{id}/away")
    suspend fun proposeAway(@Path("id") partyId: String, @Body body: NewAway): AwayResult

    @POST("parties/{id}/away/{awayId}/cancel")
    suspend fun cancelAway(@Path("id") partyId: String, @Path("awayId") awayId: String): AwayResult

    @GET("hallmarking/trips")
    suspend fun hallmarkTrips(@Query("lotId") lotId: String?): List<HallmarkTrip>

    /** multipart: `data` (JSON) and, when there is one, `photo` (the centre's receipt, JPEG). */
    @Multipart
    @POST("hallmarking/trips")
    suspend fun sendToHallmarking(@Part data: MultipartBody.Part, @Part photo: MultipartBody.Part?): HallmarkTrip

    @Multipart
    @POST("hallmarking/trips/{id}/received")
    suspend fun hallmarkBack(@Path("id") tripId: String, @Part data: MultipartBody.Part, @Part photo: MultipartBody.Part?): HallmarkTrip

    @GET("hallmarking/centres")
    suspend fun hallmarkCentres(): HallmarkCentres

    @POST("money")
    suspend fun recordMoney(@Body body: NewMoneyEntry): MoneyEntry

    @GET("money")
    suspend fun money(@Query("partyId") partyId: String?, @Query("status") status: String?): List<MoneyEntry>

    @GET("settlements/preview")
    suspend fun settlementPreview(@Query("partyId") partyId: String): SettlementPreview

    @GET("settlements")
    suspend fun settlements(@Query("partyId") partyId: String): List<Settlement>

    @POST("settlements/{id}/payments")
    suspend fun recordPayment(@Path("id") settlementId: String, @Body body: NewPayment): MoneyEntry
    // Trust

    @GET("whatsapp/opt-in-words")
    suspend fun optInWords(@Query("lang") lang: String): ShownText

    @GET("notice")
    suspend fun notice(@Query("lang") lang: String): PrivacyNoticeText

    @POST("parties/{id}/notice")
    suspend fun noticeShown(@Path("id") id: String, @Body body: NoticeShown): Party

    @GET("grievances")
    suspend fun grievances(@Query("status") status: String?): List<OwnerGrievance>

    @POST("grievances/{id}/answer")
    suspend fun answerGrievance(@Path("id") id: String, @Body body: AnswerRequest): OwnerGrievance

    // Disputes and assay

    @GET("disputes")
    suspend fun disputes(@Query("status") status: String?, @Query("lotId") lotId: String?, @Query("partyId") partyId: String?): List<Dispute>

    @GET("disputes/{id}")
    suspend fun dispute(@Path("id") id: String): DisputeDetail

    /** The answer is the dispute row; the screen asks for the detail again, so the body is not read (Retrofit's Unit). */
    @POST("disputes/{id}/advance")
    suspend fun advanceDispute(@Path("id") id: String, @Body body: AdvanceDispute): Unit

    @POST("disputes/{id}/assay")
    suspend fun recordAssay(@Path("id") id: String, @Body body: AssayResult): Unit

    @POST("disputes/{id}/close")
    suspend fun closeDispute(@Path("id") id: String, @Body body: CloseDispute): Unit
}
