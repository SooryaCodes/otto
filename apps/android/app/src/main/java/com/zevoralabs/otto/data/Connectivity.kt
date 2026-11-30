package com.zevoralabs.otto.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Whether the phone has a validated internet connection, for the sync status on Home. */
class Connectivity(context: Context) {
    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private val _online = MutableStateFlow(isOnlineNow())
    val online: StateFlow<Boolean> = _online.asStateFlow()

    init {
        manager.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = set(true)
            override fun onLost(network: Network) = set(false)
            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) =
                set(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        })
    }

    private fun set(value: Boolean) {
        if (_online.value != value) Log.i("OttoNet", if (value) "Online" else "Offline")
        _online.value = value
    }

    private fun isOnlineNow(): Boolean {
        val caps = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }
}
