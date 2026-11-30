package com.zevoralabs.otto

import android.app.Application
import android.util.Log
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.svg.SvgDecoder
import com.zevoralabs.otto.data.queue.SendWeighingsWorker
import kotlinx.coroutines.launch

class OttoApp : Application(), SingletonImageLoader.Factory {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        // Anything left waiting from last time goes out as soon as there is a network.
        container.scope.launch {
            val waiting = container.repository.waitingNow()
            if (waiting > 0) {
                Log.i("OttoApp", "$waiting weighings waiting from before; scheduling send")
                SendWeighingsWorker.schedule(this@OttoApp)
            }
        }
    }

    /** Scale photos are JPEGs from phones; the sample workshop's drawn photos are SVG. */
    override fun newImageLoader(context: PlatformContext): ImageLoader =
        ImageLoader.Builder(context).components { add(SvgDecoder.Factory()) }.build()
}
