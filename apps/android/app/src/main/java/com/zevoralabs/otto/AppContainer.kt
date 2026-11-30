package com.zevoralabs.otto

import android.content.Context
import com.zevoralabs.otto.camera.ScaleTextReader
import com.zevoralabs.otto.data.Connectivity
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.api.OttoApi
import com.zevoralabs.otto.data.api.OttoJson
import com.zevoralabs.otto.data.api.RetrofitOttoApi
import com.zevoralabs.otto.data.fake.FakeOttoApi
import com.zevoralabs.otto.data.local.OttoDatabase
import com.zevoralabs.otto.data.model.Weighing
import com.zevoralabs.otto.data.queue.RoomQueueStore
import com.zevoralabs.otto.data.queue.SendWeighingsWorker
import com.zevoralabs.otto.data.queue.WeighingQueue
import com.zevoralabs.otto.data.settings.SettingsStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Dispatchers
import java.io.File

/** Hand-wired dependencies. One per process, owned by [OttoApp]. */
class AppContainer(context: Context) {
    private val app = context.applicationContext
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val settings = SettingsStore(app, scope)
    val connectivity = Connectivity(app)
    val database = OttoDatabase.create(app)
    val photosDir = File(app.filesDir, "weighings").apply { mkdirs() }

    private val fakeApi by lazy {
        FakeOttoApi(photoDir = File(app.cacheDir, "fake-server-photos"), scenario = { settings.current.fakeScenario })
    }

    @Volatile private var realApi: Pair<String, OttoApi>? = null

    /** The API for this moment: the fake (debug setting) or the real server at the configured URL. */
    fun api(): OttoApi {
        val s = settings.current
        if (s.useFake) return fakeApi
        realApi?.let { (url, api) -> if (url == s.baseUrl) return api }
        return RetrofitOttoApi.create(
            baseUrl = s.baseUrl,
            token = { settings.current.token },
            debugLogging = BuildConfig.DEBUG,
        ).also { realApi = s.baseUrl to it }
    }

    val weighingQueue = WeighingQueue(
        store = RoomQueueStore(database.queueDao()),
        // Called only after construction, when [repository] exists.
        sender = { item -> repository.send(item) },
        encodeResult = { OttoJson.encodeToString(Weighing.serializer(), it) },
    )

    val repository: OttoRepository = OttoRepository(
        api = ::api,
        settings = settings,
        cache = database.cacheDao(),
        queueDao = database.queueDao(),
        queue = weighingQueue,
        scheduleSend = { SendWeighingsWorker.schedule(app) },
        json = OttoJson,
    )

    fun newScaleReader(): ScaleTextReader = ScaleTextReader()
}
