package com.zevoralabs.otto.data.api

import okhttp3.Interceptor
import okhttp3.Response

/**
 * Adds the owner's token to every request. When the API answers 401 to a request that carried a
 * token, that session is over (it expired, or the server no longer knows it): [onRejected] gets the
 * token that was refused, so the app can sign out and show sign in. A 401 without a token, such as
 * a wrong password at sign in, is only the caller's error.
 */
class BearerAuth(
    private val token: () -> String?,
    private val onRejected: (String) -> Unit = {},
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val bearer = token()
        val request = chain.request()
        if (bearer.isNullOrBlank()) return chain.proceed(request)
        val response = chain.proceed(request.newBuilder().header("Authorization", "Bearer $bearer").build())
        if (response.code == 401) onRejected(bearer)
        return response
    }
}
