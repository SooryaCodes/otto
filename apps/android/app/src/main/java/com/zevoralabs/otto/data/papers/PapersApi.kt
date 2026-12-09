package com.zevoralabs.otto.data.papers

import android.util.Log
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OfflineException
import com.zevoralabs.otto.data.api.OttoJson
import com.zevoralabs.otto.data.api.RetrofitOttoApi
import com.zevoralabs.otto.data.model.ApiErrorBody
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * The papers endpoints the app uses: the Kerala e-way check before a big issue or delivery is saved,
 * and HUIDs from a hallmarking receipt. Kept apart from OttoApi so this feature stays in its own files.
 */
interface PapersApi {
    /** GET /workshop/papers: today's rates, each with the purity it was saved for. */
    suspend fun settings(): PaperSettings
    suspend fun checkEway(request: EwayRequest): EwayResult
    suspend fun huids(lotId: String): List<Huid>
    suspend fun addHuids(lotId: String, data: NewHuids, receiptJpeg: ByteArray): List<Huid>
}

interface PapersService {
    @GET("workshop/papers")
    suspend fun settings(): PaperSettings

    @POST("papers/eway/check")
    suspend fun checkEway(@Body body: EwayRequest): EwayResult

    @GET("lots/{id}/huids")
    suspend fun huids(@Path("id") lotId: String): List<Huid>

    @Multipart
    @POST("lots/{id}/huids")
    suspend fun addHuids(@Path("id") lotId: String, @Part data: MultipartBody.Part, @Part photo: MultipartBody.Part): List<Huid>
}

class RetrofitPapersApi(private val service: PapersService, private val json: Json = OttoJson) : PapersApi {
    override suspend fun settings(): PaperSettings = call { service.settings() }

    override suspend fun checkEway(request: EwayRequest): EwayResult = call { service.checkEway(request) }

    override suspend fun huids(lotId: String): List<Huid> = call { service.huids(lotId) }

    override suspend fun addHuids(lotId: String, data: NewHuids, receiptJpeg: ByteArray): List<Huid> = call {
        service.addHuids(lotId, dataPart(data, json), receiptPart(receiptJpeg))
    }

    private suspend fun <T> call(block: suspend () -> T): T {
        try {
            return block()
        } catch (e: HttpException) {
            val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull()
            val parsed = raw?.let { runCatching { json.decodeFromString(ApiErrorBody.serializer(), it) }.getOrNull() }
            throw ApiException(e.code(), parsed?.error?.code ?: "HTTP_${e.code()}", parsed?.error?.message ?: e.message())
        } catch (e: SerializationException) {
            Log.e(TAG, "Response did not match the contract", e)
            throw ApiException(0, "BAD_RESPONSE", e.message ?: "Response did not match the contract")
        } catch (e: IOException) {
            throw OfflineException(e)
        }
    }

    companion object {
        private const val TAG = "OttoPapers"
        private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()
        private val JPEG = "image/jpeg".toMediaType()

        fun dataPart(data: NewHuids, json: Json = OttoJson): MultipartBody.Part =
            MultipartBody.Part.createFormData("data", null, json.encodeToString(NewHuids.serializer(), data).toRequestBody(JSON_TYPE))

        fun receiptPart(jpeg: ByteArray): MultipartBody.Part =
            MultipartBody.Part.createFormData("photo", "receipt.jpg", jpeg.toRequestBody(JPEG))

        fun create(baseUrl: String, token: () -> String?, json: Json = OttoJson): RetrofitPapersApi {
            val auth = Interceptor { chain ->
                val bearer = token()
                val request = chain.request()
                chain.proceed(if (bearer.isNullOrBlank()) request else request.newBuilder().header("Authorization", "Bearer $bearer").build())
            }
            val client = OkHttpClient.Builder()
                .addInterceptor(auth)
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS)
                .writeTimeout(60, TimeUnit.SECONDS)
                .build()
            val retrofit = Retrofit.Builder()
                .baseUrl(RetrofitOttoApi.normaliseBaseUrl(baseUrl))
                .client(client)
                .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
                .build()
            return RetrofitPapersApi(retrofit.create(PapersService::class.java), json)
        }
    }
}
