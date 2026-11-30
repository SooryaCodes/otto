package com.zevoralabs.otto

import android.os.Bundle
import android.graphics.Color
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.runtime.CompositionLocalProvider
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.nav.OttoNavHost
import com.zevoralabs.otto.ui.theme.OttoTheme

/** AppCompatActivity so per-app languages (AppCompatDelegate) work back to Android 8. */
class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Light ground everywhere: dark status and navigation icons, whatever the phone's theme.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        val container = (application as OttoApp).container
        setContent {
            OttoTheme {
                CompositionLocalProvider(LocalContainer provides container) {
                    OttoNavHost(container)
                }
            }
        }
    }
}
