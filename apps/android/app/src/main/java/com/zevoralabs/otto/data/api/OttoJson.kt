package com.zevoralabs.otto.data.api

import kotlinx.serialization.json.Json

/** One JSON configuration for the API, the offline queue and the list cache. */
val OttoJson: Json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    coerceInputValues = true
    encodeDefaults = true
}
