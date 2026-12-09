package com.zevoralabs.otto.ui.nav

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.zevoralabs.otto.AppContainer
import com.zevoralabs.otto.R
import com.zevoralabs.otto.ui.components.Chrome
import com.zevoralabs.otto.ui.components.LocalChrome
import com.zevoralabs.otto.ui.disputes.DisputeScreen
import com.zevoralabs.otto.ui.disputes.DisputesScreen
import com.zevoralabs.otto.ui.home.HomeScreen
import com.zevoralabs.otto.ui.lots.LotDetailScreen
import com.zevoralabs.otto.ui.lots.LotsScreen
import com.zevoralabs.otto.ui.lots.NewLotScreen
import com.zevoralabs.otto.ui.needsyou.NeedsYouScreen
import com.zevoralabs.otto.ui.papers.HuidEntryScreen
import com.zevoralabs.otto.ui.parties.AddPartyScreen
import com.zevoralabs.otto.ui.parties.PartiesScreen
import com.zevoralabs.otto.ui.parties.PersonScreen
import com.zevoralabs.otto.ui.settings.SettingsScreen
import com.zevoralabs.otto.ui.signin.SignInScreen
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import com.zevoralabs.otto.ui.weigh.WeighScreen

val LocalContainer = staticCompositionLocalOf<AppContainer> { error("No AppContainer") }

private data class Tab(val route: Any, val label: Int, @DrawableRes val icon: Int)

private val tabs = listOf(
    Tab(HomeRoute, R.string.nav_today, R.drawable.ic_scale),
    Tab(LotsRoute, R.string.nav_lots, R.drawable.ic_bars),
    Tab(NeedsYouRoute, R.string.nav_otto, R.drawable.ic_ledger),
    Tab(PartiesRoute, R.string.nav_people, R.drawable.ic_people),
)

@Composable
fun OttoNavHost(container: AppContainer) {
    val nav = rememberNavController()
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val backStack by nav.currentBackStackEntryAsState()
    val destination = backStack?.destination
    val onTab = tabs.any { tab -> destination?.hasRoute(tab.route::class) == true }
    // Chosen once: changing a NavHost's start destination would rebuild the graph.
    val start: Any = remember { if (settings.signedIn) HomeRoute else SignInRoute }

    // Signing out from anywhere returns to Sign in with nothing behind it.
    LaunchedEffect(settings.signedIn) {
        val atSignIn = nav.currentDestination?.hasRoute(SignInRoute::class) == true
        if (!settings.signedIn && !atSignIn && nav.currentDestination != null) {
            nav.navigate(SignInRoute) { popUpTo(0) { inclusive = true } }
        }
    }

    val chrome = remember { Chrome() }

    CompositionLocalProvider(LocalChrome provides chrome) {
        Scaffold(
            containerColor = if (chrome.dark) OttoColors.Ink else OttoColors.Ground,
            bottomBar = { if (onTab) BottomBar(nav, container) },
        ) { padding ->
            // The status bar keeps the ground colour; content scrolls under nothing. statusBarsPadding here
            // consumes the inset, so screens below do not pad for it again.
            Box(Modifier.fillMaxSize().background(if (chrome.dark) OttoColors.Ink else OttoColors.Ground).statusBarsPadding().padding(bottom = padding.calculateBottomPadding())) {
                NavHost(
                    navController = nav,
                    startDestination = start,
                ) {
                    composable<SignInRoute> {
                        SignInScreen(onSignedIn = { nav.navigate(HomeRoute) { popUpTo(0) { inclusive = true } } })
                    }
                    composable<HomeRoute> {
                        HomeScreen(
                            onWeigh = { nav.navigate(WeighRoute()) },
                            onLot = { nav.navigate(LotDetailRoute(it)) },
                            onNeedsYou = { nav.navigateTab(NeedsYouRoute) },
                            onSettings = { nav.navigate(SettingsRoute) },
                            onPerson = { nav.navigate(PersonRoute(it)) },
                        )
                    }
                    composable<LotsRoute> {
                        LotsScreen(onLot = { nav.navigate(LotDetailRoute(it)) }, onNewLot = { nav.navigate(NewLotRoute) })
                    }
                    composable<NeedsYouRoute> {
                        NeedsYouScreen(
                            onPerson = { nav.navigate(PersonRoute(it)) },
                            onDispute = { nav.navigate(DisputeRoute(it)) },
                            onDisputes = { nav.navigate(DisputesRoute) },
                        )
                    }
                    composable<DisputesRoute> { DisputesScreen(onBack = { nav.popBackStack() }, onDispute = { nav.navigate(DisputeRoute(it)) }) }
                    composable<DisputeRoute> { entry ->
                        DisputeScreen(
                            disputeId = entry.toRoute<DisputeRoute>().id,
                            onBack = { nav.popBackStack() },
                            onLot = { nav.navigate(LotDetailRoute(it)) },
                        )
                    }
                    composable<PartiesRoute> { PartiesScreen(onAdd = { nav.navigate(AddPartyRoute) }, onPerson = { nav.navigate(PersonRoute(it)) }) }
                    composable<PersonRoute> { entry -> PersonScreen(partyId = entry.toRoute<PersonRoute>().id, onBack = { nav.popBackStack() }) }
                    composable<AddPartyRoute> { AddPartyScreen(onDone = { nav.popBackStack() }) }
                    composable<NewLotRoute> {
                        NewLotScreen(
                            onBack = { nav.popBackStack() },
                            onCreated = { id -> nav.navigate(LotDetailRoute(id)) { popUpTo<NewLotRoute> { inclusive = true } } },
                        )
                    }
                    composable<LotDetailRoute> { entry ->
                        val route = entry.toRoute<LotDetailRoute>()
                        LotDetailScreen(
                            lotId = route.id,
                            onBack = { nav.popBackStack() },
                            onWeigh = { nav.navigate(WeighRoute(route.id)) },
                            onAddHuid = { nav.navigate(HuidEntryRoute(route.id)) },
                            onDispute = { nav.navigate(DisputeRoute(it)) },
                        )
                    }
                    composable<HuidEntryRoute> { entry ->
                        HuidEntryScreen(lotId = entry.toRoute<HuidEntryRoute>().lotId, onDone = { nav.popBackStack() })
                    }
                    composable<WeighRoute> { entry ->
                        val route = entry.toRoute<WeighRoute>()
                        WeighScreen(
                            initialLotId = route.lotId,
                            onClose = { nav.popBackStack() },
                        )
                    }
                    composable<SettingsRoute> { SettingsScreen(onBack = { nav.popBackStack() }) }
                }
            }
        }
    }
}

private fun NavHostController.navigateTab(route: Any) {
    navigate(route) {
        // Today is the root once signed in. The graph's start is Sign in when the app opened signed out,
        // and popping up to that (not on the stack) popped nothing: tabs piled up, Back walked through
        // every tab ever opened, and tapping Lots could bring back Needs you.
        popUpTo<HomeRoute> { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

@Composable
private fun BottomBar(nav: NavHostController, container: AppContainer) {
    val backStack by nav.currentBackStackEntryAsState()
    val needsYou by container.repository.needsYouCount.collectAsStateWithLifecycle()
    NavigationBar(containerColor = OttoColors.Surface, tonalElevation = 0.dp) {
        tabs.forEach { tab ->
            val selected = backStack?.destination?.hasRoute(tab.route::class) == true
            NavigationBarItem(
                selected = selected,
                onClick = { nav.navigateTab(tab.route) },
                icon = {
                    if (tab.route == NeedsYouRoute && needsYou > 0) {
                        BadgedBox(badge = { Badge(containerColor = OttoColors.Ink, contentColor = OttoColors.OnInk) { Text(needsYou.toString()) } }) {
                            Icon(painterResource(tab.icon), contentDescription = null)
                        }
                    } else {
                        Icon(painterResource(tab.icon), contentDescription = null)
                    }
                },
                label = { Text(stringResource(tab.label), style = OttoType.Small.copy(color = androidx.compose.ui.graphics.Color.Unspecified)) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = OttoColors.Ink,
                    selectedTextColor = OttoColors.Ink,
                    unselectedIconColor = OttoColors.Ink3,
                    unselectedTextColor = OttoColors.Ink3,
                    indicatorColor = OttoColors.Surface2,
                ),
            )
        }
    }
}
