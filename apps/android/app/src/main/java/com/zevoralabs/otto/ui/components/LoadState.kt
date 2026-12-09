package com.zevoralabs.otto.ui.components

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.Loaded
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.api.OfflineException

/** Text that is either a string resource (translated) or raw text from the API. */
sealed interface UiText {
    data class Res(@StringRes val id: Int, val args: List<String> = emptyList()) : UiText
    data class Raw(val text: String) : UiText

    @Composable
    fun asString(): String = when (this) {
        // Arguments are always strings, so digits never change with the app language.
        is Res -> stringResource(id, *args.toTypedArray())
        is Raw -> text
    }

    companion object {
        /** API codes said in the app's language rather than the API's English. */
        private val CODES = mapOf(
            "AWAY_REASON_NOT_KEPT" to R.string.error_away_reason,
            "PAYMENT_MORE_THAN_LEFT" to R.string.error_payment_too_much,
            "NOTHING_LEFT" to R.string.error_nothing_left,
            "SETTLEMENT_NOT_APPROVED" to R.string.error_not_approved,
        )

        fun of(error: Throwable): UiText = when (error) {
            is OfflineException -> Res(R.string.error_offline_nothing)
            is ApiException -> CODES[error.code]?.let { Res(it) } ?: Raw(error.message)
            else -> Res(R.string.error_generic, listOf(error.message ?: error.javaClass.simpleName))
        }
    }
}

sealed interface LoadState<out T> {
    data object Loading : LoadState<Nothing>
    data class Ready<T>(val value: T, val updatedAtMillis: Long, val fromCache: Boolean) : LoadState<T>
    data class Failed(val message: UiText) : LoadState<Nothing>
}

fun <T> Loaded<T>.toState(): LoadState.Ready<T> = LoadState.Ready(value, updatedAtMillis, fromCache)

/** Runs [block] and turns the result into a [LoadState]. */
suspend fun <T> load(block: suspend () -> Loaded<T>): LoadState<T> =
    try {
        block().toState()
    } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
    } catch (e: Throwable) {
        android.util.Log.w("OttoUi", "Load failed", e)
        LoadState.Failed(UiText.of(e))
    }
