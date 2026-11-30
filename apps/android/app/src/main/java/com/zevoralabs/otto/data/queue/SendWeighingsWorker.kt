package com.zevoralabs.otto.data.queue

import android.content.Context
import android.util.Log
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.zevoralabs.otto.OttoApp
import java.util.concurrent.TimeUnit

/** Sends waiting weighings in order when the phone is online. Backs off and retries otherwise. */
class SendWeighingsWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val queue = (applicationContext as OttoApp).container.weighingQueue
        return when (val result = queue.drain()) {
            is DrainResult.Done -> {
                Log.i(TAG, "Queue empty: sent ${result.sent}, refused ${result.failed}")
                Result.success()
            }
            is DrainResult.RetryLater -> {
                Log.i(TAG, "Will retry (attempt $runAttemptCount): ${result.reason}")
                Result.retry()
            }
        }
    }

    companion object {
        private const val TAG = "OttoQueueWorker"
        const val WORK_NAME = "otto-send-weighings"

        fun schedule(context: Context) {
            val request = OneTimeWorkRequestBuilder<SendWeighingsWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()
            // APPEND_OR_REPLACE: a new weighing never cancels a send that is already running.
            WorkManager.getInstance(context)
                .enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.APPEND_OR_REPLACE, request)
        }

        /** Stops any scheduled send (switching data source empties the queue it would drain). */
        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }
}
