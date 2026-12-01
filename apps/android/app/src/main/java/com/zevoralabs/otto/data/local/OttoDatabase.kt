package com.zevoralabs.otto.data.local

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

/** States of a weighing in the offline queue. */
object QueueState {
    /** Saved on the phone, not yet accepted by the API. Sent in [QueuedWeighing.seq] order. */
    const val WAITING = "WAITING"
    /** The API answered with a Weighing (passed, blocked or warning). [QueuedWeighing.resultJson] holds it. */
    const val SENT = "SENT"
    /** The API refused the request itself (for example an unknown lot). Not retried. */
    const val FAILED = "FAILED"
}

/**
 * One weighing captured on this phone. The photo lives in a file; [photoHash] is the SHA-256 of
 * exactly those bytes. [clientId] makes retries safe: the API returns the first result for it.
 */
@Entity(tableName = "queued_weighings", indices = [Index(value = ["clientId"], unique = true)])
data class QueuedWeighing(
    @PrimaryKey(autoGenerate = true) val seq: Long = 0,
    val clientId: String,
    val lotId: String,
    /** For lists on this phone only ("Lot 14 · gold chain"). Never sent. */
    val lotLabel: String,
    val partyName: String?,
    val direction: String,
    val kind: String,
    val phoneReading: String,
    val photoHash: String,
    val capturedAt: String,
    val photoPath: String,
    val state: String = QueueState.WAITING,
    val attempts: Int = 0,
    val lastError: String? = null,
    val weighingId: String? = null,
    val resultJson: String? = null,
    val createdAtMillis: Long,
    /** Touch typed from the testing slip ("91.70"), and the slip photo file. Added in schema version 2. */
    val touch: String? = null,
    val slipPath: String? = null,
    /** Stones handed over or set in a returned piece: count and carats ("7.50"). */
    val stoneCount: Int? = null,
    val stoneCarats: String? = null,
)

/** Last good copy of a list, shown with its time when the phone is offline. */
@Entity(tableName = "cache")
data class CacheEntry(
    @PrimaryKey val key: String,
    val json: String,
    val updatedAtMillis: Long,
)

@Dao
interface QueueDao {
    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insert(item: QueuedWeighing): Long

    @Query("SELECT * FROM queued_weighings WHERE state = 'WAITING' ORDER BY seq ASC LIMIT 1")
    suspend fun nextWaiting(): QueuedWeighing?

    @Query("SELECT * FROM queued_weighings WHERE clientId = :clientId")
    suspend fun byClientId(clientId: String): QueuedWeighing?

    @Query("SELECT * FROM queued_weighings WHERE clientId = :clientId")
    fun observe(clientId: String): Flow<QueuedWeighing?>

    @Query(
        "UPDATE queued_weighings SET state = 'SENT', weighingId = :weighingId, resultJson = :resultJson, " +
            "lastError = NULL, attempts = attempts + 1 WHERE seq = :seq",
    )
    suspend fun markSent(seq: Long, weighingId: String, resultJson: String)

    @Query("UPDATE queued_weighings SET attempts = attempts + 1, lastError = :error WHERE seq = :seq")
    suspend fun markRetry(seq: Long, error: String)

    @Query("UPDATE queued_weighings SET state = 'FAILED', attempts = attempts + 1, lastError = :error WHERE seq = :seq")
    suspend fun markFailed(seq: Long, error: String)

    @Query("UPDATE queued_weighings SET resultJson = :resultJson WHERE weighingId = :weighingId")
    suspend fun updateResult(weighingId: String, resultJson: String)

    @Query("SELECT COUNT(*) FROM queued_weighings WHERE state = 'WAITING'")
    fun waitingCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM queued_weighings WHERE state = 'WAITING'")
    suspend fun waitingCountNow(): Int

    @Query("SELECT * FROM queued_weighings ORDER BY seq DESC LIMIT :limit")
    fun recent(limit: Int): Flow<List<QueuedWeighing>>

    @Query("SELECT * FROM queued_weighings ORDER BY seq ASC")
    suspend fun all(): List<QueuedWeighing>

    @Query("DELETE FROM queued_weighings")
    suspend fun deleteAll()
}

@Dao
interface CacheDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun put(entry: CacheEntry)

    @Query("SELECT * FROM cache WHERE `key` = :key")
    suspend fun get(key: String): CacheEntry?

    @Query("DELETE FROM cache")
    suspend fun clear()
}

@Database(entities = [QueuedWeighing::class, CacheEntry::class], version = 2, exportSchema = true)
abstract class OttoDatabase : RoomDatabase() {
    abstract fun queueDao(): QueueDao
    abstract fun cacheDao(): CacheDao

    companion object {
        fun create(context: Context): OttoDatabase =
            Room.databaseBuilder(context.applicationContext, OttoDatabase::class.java, "otto.db").addMigrations(MIGRATION_1_2).build()

        /** Version 2: touch, slip photo and stones on a queued weighing. Weighings already waiting keep their place. */
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE queued_weighings ADD COLUMN touch TEXT")
                db.execSQL("ALTER TABLE queued_weighings ADD COLUMN slipPath TEXT")
                db.execSQL("ALTER TABLE queued_weighings ADD COLUMN stoneCount INTEGER")
                db.execSQL("ALTER TABLE queued_weighings ADD COLUMN stoneCarats TEXT")
            }
        }
    }
}
