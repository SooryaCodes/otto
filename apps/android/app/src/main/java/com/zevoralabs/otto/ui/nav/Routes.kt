package com.zevoralabs.otto.ui.nav

import kotlinx.serialization.Serializable

@Serializable data object SignInRoute
@Serializable data object HomeRoute
@Serializable data object LotsRoute
@Serializable data object NeedsYouRoute
@Serializable data object PartiesRoute
@Serializable data object AddPartyRoute
@Serializable data object NewLotRoute
@Serializable data object SettingsRoute
@Serializable data class LotDetailRoute(val id: String)
@Serializable data class WeighRoute(val lotId: String? = null)
@Serializable data class PersonRoute(val id: String)
@Serializable data class HuidEntryRoute(val lotId: String)
@Serializable data object DisputesRoute
@Serializable data class DisputeRoute(val id: String)
