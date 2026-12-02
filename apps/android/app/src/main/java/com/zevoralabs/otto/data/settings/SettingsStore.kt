package com.zevoralabs.otto.data.settings

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.zevoralabs.otto.BuildConfig
import com.zevoralabs.otto.data.SourceSettings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.runBlocking

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "otto_settings")

/** What the sample (fake) API does with the next weighing. Debug only. */
enum class FakeScenario { PASS, BLOCK, WARN }

/** Scale profile: how many decimals the display shows and its capacity. The workshop's, from the API. */
data class ScaleProfile(val decimals: Int = 3, val capacityMg: Long = 6_000_000)

data class AppSettings(
    val token: String? = null,
    val userName: String = "",
    val userRole: String = "",
    /** Last copy of the workshop's name from GET /workshop, so Today has it offline and at start. */
    val workshopName: String = "",
    val baseUrl: String = BuildConfig.DEFAULT_BASE_URL,
    val useFake: Boolean = BuildConfig.DEFAULT_USE_FAKE,
    /** Last copy of the workshop's scale from GET /workshop. */
    val scale: ScaleProfile = ScaleProfile(),
    val fakeScenario: FakeScenario = FakeScenario.PASS,
    val demoReading: String = "62.000",
) {
    val signedIn: Boolean get() = !token.isNullOrBlank()
    val isOwner: Boolean get() = userRole == "owner"
}

/** Token and settings in DataStore. The app language is kept by AppCompat, not here. */
class SettingsStore(context: Context, scope: CoroutineScope) : SourceSettings {
    private val store = context.applicationContext.dataStore

    private object Keys {
        val token = stringPreferencesKey("token")
        val userName = stringPreferencesKey("user_name")
        val userRole = stringPreferencesKey("user_role")
        val workshopName = stringPreferencesKey("workshop_name")
        val baseUrl = stringPreferencesKey("base_url")
        val useFake = booleanPreferencesKey("use_fake")
        val scaleDecimals = intPreferencesKey("scale_decimals")
        /** Grams, from before the scale came from the API. Read once as a fallback. */
        val scaleCapacityG = intPreferencesKey("scale_capacity_g")
        val scaleCapacityMg = longPreferencesKey("scale_capacity_mg")
        val fakeScenario = stringPreferencesKey("fake_scenario")
        val demoReading = stringPreferencesKey("demo_reading")
    }

    private fun Preferences.toSettings() = AppSettings(
        token = this[Keys.token],
        userName = this[Keys.userName] ?: "",
        userRole = this[Keys.userRole] ?: "",
        workshopName = this[Keys.workshopName] ?: "",
        baseUrl = this[Keys.baseUrl] ?: BuildConfig.DEFAULT_BASE_URL,
        useFake = if (BuildConfig.ALLOW_SAMPLE) this[Keys.useFake] ?: BuildConfig.DEFAULT_USE_FAKE else false,
        scale = ScaleProfile(
            decimals = this[Keys.scaleDecimals] ?: 3,
            capacityMg = this[Keys.scaleCapacityMg] ?: this[Keys.scaleCapacityG]?.let { it * 1000L } ?: 6_000_000,
        ),
        fakeScenario = this[Keys.fakeScenario]?.let { runCatching { FakeScenario.valueOf(it) }.getOrNull() }
            ?: FakeScenario.PASS,
        demoReading = this[Keys.demoReading] ?: "62.000",
    )

    /** Read once at start so the first screen (sign in or home) is known without waiting. */
    private val initial: AppSettings = runBlocking { store.data.first().toSettings() }

    val settings: StateFlow<AppSettings> =
        store.data.map { it.toSettings() }.stateIn(scope, SharingStarted.Eagerly, initial)

    val current: AppSettings get() = settings.value

    suspend fun saveSession(token: String, userName: String, role: String) {
        store.edit {
            it[Keys.token] = token
            it[Keys.userName] = userName
            it[Keys.userRole] = role
        }
    }

    /** Signs out and forgets the workshop copy, which belongs to that session's workshop. */
    suspend fun signOut() {
        store.edit {
            it.remove(Keys.token)
            it.remove(Keys.userName)
            it.remove(Keys.userRole)
            it.remove(Keys.workshopName)
            it.remove(Keys.scaleDecimals)
            it.remove(Keys.scaleCapacityG)
            it.remove(Keys.scaleCapacityMg)
        }
    }

    override val usingFake: Boolean get() = current.useFake

    override suspend fun forgetSession() = signOut()

    suspend fun setBaseUrl(url: String) = store.edit { it[Keys.baseUrl] = url.trim() }
    override suspend fun setUseFake(value: Boolean) {
        store.edit { it[Keys.useFake] = value }
    }

    /** Keeps the workshop's name and scale from the API, for Today and for Settings offline. */
    suspend fun saveWorkshop(name: String, scale: ScaleProfile) = store.edit {
        it[Keys.workshopName] = name.trim()
        it[Keys.scaleDecimals] = scale.decimals
        it[Keys.scaleCapacityMg] = scale.capacityMg
        it.remove(Keys.scaleCapacityG)
    }
    suspend fun setFakeScenario(value: FakeScenario) = store.edit { it[Keys.fakeScenario] = value.name }
    suspend fun setDemoReading(value: String) = store.edit { it[Keys.demoReading] = value.trim() }
}
