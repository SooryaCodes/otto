package com.zevoralabs.otto.data.api

import com.zevoralabs.otto.data.model.WeighingData
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Builds the multipart body of POST /weighings exactly as API.md describes:
 * a `photo` part (the JPEG bytes that were hashed) and a `data` part (JSON).
 */
object WeighingMultipart {
    const val DATA_FIELD = "data"
    const val PHOTO_FIELD = "photo"
    const val SLIP_FIELD = "slip"
    val JPEG = "image/jpeg".toMediaType()
    val JSON = "application/json; charset=utf-8".toMediaType()

    fun dataPart(data: WeighingData, json: Json = OttoJson): MultipartBody.Part =
        MultipartBody.Part.createFormData(
            DATA_FIELD,
            null,
            json.encodeToString(WeighingData.serializer(), data).toRequestBody(JSON),
        )

    fun photoPart(clientId: String, jpeg: ByteArray): MultipartBody.Part =
        MultipartBody.Part.createFormData(PHOTO_FIELD, "$clientId.jpg", jpeg.toRequestBody(JPEG))

    /** The photo of the touch testing slip, when one was taken. */
    fun slipPart(clientId: String, jpeg: ByteArray?): MultipartBody.Part? =
        jpeg?.let { MultipartBody.Part.createFormData(SLIP_FIELD, "$clientId-slip.jpg", it.toRequestBody(JPEG)) }

    /** The whole form body, as Retrofit sends it. Used by tests and for logging sizes. */
    fun body(data: WeighingData, jpeg: ByteArray, json: Json = OttoJson, slip: ByteArray? = null): MultipartBody =
        MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addPart(dataPart(data, json))
            .addPart(photoPart(data.clientId, jpeg))
            .apply { slipPart(data.clientId, slip)?.let(::addPart) }
            .build()
}
