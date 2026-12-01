package com.zevoralabs.otto.data.api

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Multipart parts for the hallmarking trip calls: a `data` part (JSON) and, when there is one,
 * a `photo` part with the centre's receipt as a JPEG.
 */
object HallmarkMultipart {
    fun <T> dataPart(serializer: KSerializer<T>, value: T, json: Json = OttoJson): MultipartBody.Part =
        MultipartBody.Part.createFormData(
            WeighingMultipart.DATA_FIELD,
            null,
            json.encodeToString(serializer, value).toRequestBody(WeighingMultipart.JSON),
        )

    fun photoPart(jpeg: ByteArray): MultipartBody.Part =
        MultipartBody.Part.createFormData(WeighingMultipart.PHOTO_FIELD, "receipt.jpg", jpeg.toRequestBody(WeighingMultipart.JPEG))
}
