package com.zevoralabs.otto.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

/**
 * What sits behind the status and navigation bars. Light ground everywhere, except the camera,
 * which goes edge to edge on ink so no pale strips frame the viewfinder.
 */
class Chrome {
    var dark by mutableStateOf(false)
}

val LocalChrome = staticCompositionLocalOf { Chrome() }

/** While this is on screen: ink behind the system bars, and light status and navigation icons. */
@Composable
fun DarkChrome() {
    val chrome = LocalChrome.current
    val view = LocalView.current
    DisposableEffect(chrome, view) {
        val controller = view.context.findActivity()?.window?.let { WindowCompat.getInsetsController(it, view) }
        chrome.dark = true
        controller?.isAppearanceLightStatusBars = false
        controller?.isAppearanceLightNavigationBars = false
        onDispose {
            chrome.dark = false
            controller?.isAppearanceLightStatusBars = true
            controller?.isAppearanceLightNavigationBars = true
        }
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
