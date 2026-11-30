package com.zevoralabs.otto.data

import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.model.Weighing

/** One row of Today's recent weighings: from the API, or still on this phone waiting to send. */
data class RecentItem(
    /** The API's weighing id, or the phone's clientId for one the API does not have yet. */
    val key: String,
    val lotId: String,
    val direction: String,
    val kind: String,
    val partyName: String?,
    val weight: String?,
    /** The API's status (pending, locked, blocked, disputed); null while still on the phone. */
    val status: String?,
    /** [QueueState.WAITING] or [QueueState.FAILED] for a weighing the API does not have; null otherwise. */
    val queueState: String?,
    val photoUrl: String?,
    /** The photo file on this phone, when this phone took it (no download needed). */
    val localPhotoPath: String?,
    /** ISO time from the API. */
    val createdAt: String?,
    /** When this phone took it, for weighings not yet on the API. */
    val createdAtMillis: Long?,
)

/**
 * Today's list: weighings still on this phone first (waiting to send, or refused), newest first,
 * then the API's recent weighings from every phone in the order the API sends them (newest first).
 * A weighing this phone sent appears once, as the API has it, with the photo file from this phone.
 * Nothing is computed: weights and statuses are the API's.
 */
object RecentWeighings {
    fun merge(server: List<Weighing>, local: List<LocalWeighing>, limit: Int = 20): List<RecentItem> {
        val unsent = local
            .filter { it.queueState != QueueState.SENT }
            .sortedByDescending { it.createdAtMillis }
            .map { w ->
                RecentItem(
                    key = w.clientId,
                    lotId = w.lotId,
                    direction = w.direction,
                    kind = w.kind,
                    partyName = w.partyName,
                    weight = null,
                    status = null,
                    queueState = w.queueState,
                    photoUrl = null,
                    localPhotoPath = w.photoPath,
                    createdAt = null,
                    createdAtMillis = w.createdAtMillis,
                )
            }
        val photoById = local.mapNotNull { w -> w.weighing?.id?.let { it to w.photoPath } }.toMap()
        val fromServer = server.distinctBy { it.id }.map { w ->
            RecentItem(
                key = w.id,
                lotId = w.lotId.ifBlank { w.lot?.id.orEmpty() },
                direction = w.direction,
                kind = w.kind,
                partyName = w.karigar?.name,
                weight = w.weight,
                status = w.status,
                queueState = null,
                photoUrl = w.photoUrl,
                localPhotoPath = photoById[w.id],
                createdAt = w.createdAt,
                createdAtMillis = null,
            )
        }
        return (unsent + fromServer).take(limit)
    }
}
