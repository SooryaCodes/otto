package com.zevoralabs.otto

import android.content.Context
import android.util.Log
import com.zevoralabs.otto.camera.ScaleTextReader
import com.zevoralabs.otto.data.Connectivity
import com.zevoralabs.otto.data.DataSourceSwitch
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.api.OttoApi
import com.zevoralabs.otto.data.api.OttoJson
import com.zevoralabs.otto.data.api.RetrofitOttoApi
import com.zevoralabs.otto.data.fake.FakeOttoApi
import com.zevoralabs.otto.data.local.OttoDatabase
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.papers.FakePapersApi
import com.zevoralabs.otto.data.papers.PapersApi
import com.zevoralabs.otto.data.papers.RetrofitPapersApi
import com.zevoralabs.otto.data.queue.RoomQueueStore
import com.zevoralabs.otto.data.queue.SendWeighingsWorker
import com.zevoralabs.otto.data.queue.WeighingQueue
import com.zevoralabs.otto.data.settings.SettingsStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.File

/** Hand-wired dependencies. One per process, owned by [OttoApp]. */
class AppContainer(context: Context) {
    private val app = context.applicationContext
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val settings = SettingsStore(app, scope)
    val connectivity = Connectivity(app)
    val database = OttoDatabase.create(app)
    val photosDir = File(app.filesDir, "weighings").apply { mkdirs() }

    private val fakePhotos = File(app.cacheDir, "fake-server-photos")
    private val fakeVoice = File(app.filesDir, "sample-voice")
    @Volatile private var fake: FakeOttoApi? = null

    /** The in-memory sample workshop, made on first use and dropped by [resetFake]. */
    private fun fakeApi(): FakeOttoApi = fake ?: synchronized(this) {
        fake ?: FakeOttoApi(photoDir = fakePhotos, scenario = { settings.current.fakeScenario }, voiceDir = fakeVoice).also { fake = it }
    }

    /** Forgets the sample workshop and its photos; the next use starts from fresh sample data. */
    private fun resetFake() {
        synchronized(this) { fake = null }
        fakePhotos.deleteRecursively()
    }

    @Volatile private var realApi: Pair<String, OttoApi>? = null

    /** The API for this moment: the fake (debug setting) or the real server at the configured URL. */
    fun api(): OttoApi {
        val s = settings.current
        if (s.useFake) return fakeApi()
        realApi?.let { (url, api) -> if (url == s.baseUrl) return api }
        return RetrofitOttoApi.create(
            baseUrl = s.baseUrl,
            token = { settings.current.token },
            debugLogging = BuildConfig.DEBUG,
            onTokenRejected = ::sessionRefused,
        ).also { realApi = s.baseUrl to it }
    }

    /**
     * The API refused the owner's token (expired, or the server forgot it): sign out, and the app
     * goes back to sign in. Only for the token still in use, so a late answer from an old session
     * never signs out a new one.
     */
    private fun sessionRefused(refused: String) {
        if (settings.current.token != refused) return
        scope.launch {
            if (settings.current.token == refused) {
                Log.i("OttoAuth", "Session refused by the API: signing out")
                repository.signOut()
            }
        }
    }

    val weighingQueue = WeighingQueue(
        store = RoomQueueStore(database.queueDao()),
        // Called only after construction, when [repository] exists.
        sender = { item -> repository.send(item) },
        encodeResult = { OttoJson.encodeToString(Weighing.serializer(), it) },
    )

    private val sourceSwitch = DataSourceSwitch(
        settings = settings,
        queue = weighingQueue,
        cache = database.cacheDao(),
        cancelSending = { SendWeighingsWorker.cancel(app) },
        resetFake = ::resetFake,
    )

    val repository: OttoRepository = OttoRepository(
        api = ::api,
        settings = settings,
        cache = database.cacheDao(),
        queueDao = database.queueDao(),
        queue = weighingQueue,
        scheduleSend = { SendWeighingsWorker.schedule(app) },
        json = OttoJson,
        sourceSwitch = sourceSwitch,
    )

    fun newScaleReader(): ScaleTextReader = ScaleTextReader()

    // Papers: the e-way check and HUIDs (their own client, so OttoApi stays as it is).

    @Volatile private var fakePapers: FakePapersApi? = null
    @Volatile private var realPapers: Pair<String, PapersApi>? = null

    /** The papers endpoints for this moment, from the same source as [api]. */
    fun papersApi(): PapersApi {
        val s = settings.current
        if (s.useFake) return fakePapers ?: FakePapersApi(lot = { id -> fakeApi().lot(id) }).also { fakePapers = it }
        realPapers?.let { (url, api) -> if (url == s.baseUrl) return api }
        return RetrofitPapersApi.create(baseUrl = s.baseUrl, token = { settings.current.token }, onTokenRejected = ::sessionRefused)
            .also { realPapers = s.baseUrl to it }
    }
}
