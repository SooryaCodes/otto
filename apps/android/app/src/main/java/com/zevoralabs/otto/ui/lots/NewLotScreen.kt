package com.zevoralabs.otto.ui.lots

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.NewLot
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.Disclosure
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.components.purityLabel
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneOffset

enum class DateKind { DUE, OCCASION }

class NewLotViewModel(private val repo: OttoRepository) : ViewModel() {
    var parties by mutableStateOf<LoadState<List<Party>>>(LoadState.Loading)
        private set
    var karigarId by mutableStateOf<String?>(null)
    var shopId by mutableStateOf<String?>(null)
    var item by mutableStateOf("")
    var metal by mutableStateOf("gold")
    var purity by mutableStateOf(916)
    /** plain, stone_set, kundan or enamel: stone work records gross, stones and net gold on return. */
    var itemType by mutableStateOf(com.zevoralabs.otto.data.model.ItemType.PLAIN)
    var dateKind by mutableStateOf(DateKind.DUE)
    var date by mutableStateOf<String?>(null)
    var showErrors by mutableStateOf(false)
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    init {
        viewModelScope.launch { parties = load { repo.parties() } }
    }

    fun create(onCreated: (String) -> Unit) {
        showErrors = true
        val k = karigarId ?: return
        if (item.isBlank() || date == null || busy) return
        if (dateKind == DateKind.OCCASION && shopId == null) return
        viewModelScope.launch {
            busy = true
            error = null
            try {
                val lot = repo.createLot(
                    NewLot(
                        karigarId = k,
                        item = item.trim(),
                        metal = metal,
                        purityPpt = purity,
                        dueDate = if (dateKind == DateKind.DUE) date else null,
                        itemType = itemType,
                    ),
                    shopId = if (dateKind == DateKind.OCCASION) shopId else null,
                    occasionDate = if (dateKind == DateKind.OCCASION) date else null,
                )
                onCreated(lot.id)
            } catch (e: Exception) {
                error = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewLotScreen(onBack: () -> Unit, onCreated: (String) -> Unit) {
    val container = LocalContainer.current
    val vm: NewLotViewModel = viewModel { NewLotViewModel(container.repository) }
    var pickDate by remember { mutableStateOf(false) }
    val required = stringResource(R.string.field_required)

    Column(Modifier.fillMaxSize().background(OttoColors.Ground).imePadding()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(stringResource(R.string.lot_new_title), onBack = onBack)
            when (val p = vm.parties) {
                LoadState.Loading -> LoadingBox()
                is LoadState.Failed -> EmptyState(p.message.asString())
                is LoadState.Ready -> Column(
                    Modifier.padding(horizontal = ScreenPadding),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    OttoCard {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            CardHeading(stringResource(R.string.lot_karigar))
                            Chips(
                                options = p.value.filter { it.type == PartyType.KARIGAR }.map { it.id to it.name },
                                selected = vm.karigarId,
                                onSelect = { vm.karigarId = it },
                            )
                            if (vm.showErrors && vm.karigarId == null) Text(required, style = OttoType.Note.copy(color = OttoColors.Bad))
                            OttoField(vm.item, { vm.item = it }, stringResource(R.string.lot_item), error = if (vm.showErrors && vm.item.isBlank()) required else null)
                            FieldLabel(stringResource(R.string.lot_metal))
                            Chips(
                                options = listOf("gold" to stringResource(R.string.metal_gold), "silver" to stringResource(R.string.metal_silver)),
                                selected = vm.metal,
                                onSelect = {
                                    vm.metal = it
                                    vm.purity = if (it == "silver") 925 else 916
                                },
                            )
                            FieldLabel(stringResource(R.string.lot_purity))
                            Chips(
                                options = (if (vm.metal == "silver") listOf(925, 999) else listOf(916, 750, 999)).map { it to purityLabel(it) },
                                selected = vm.purity,
                                onSelect = { vm.purity = it },
                            )
                            FieldLabel(stringResource(R.string.lot_item_type))
                            Chips(
                                options = listOf(
                                    com.zevoralabs.otto.data.model.ItemType.PLAIN to stringResource(R.string.item_type_plain),
                                    com.zevoralabs.otto.data.model.ItemType.STONE_SET to stringResource(R.string.item_type_stone_set),
                                    com.zevoralabs.otto.data.model.ItemType.KUNDAN to stringResource(R.string.item_type_kundan),
                                    com.zevoralabs.otto.data.model.ItemType.ENAMEL to stringResource(R.string.item_type_enamel),
                                ),
                                selected = vm.itemType,
                                onSelect = { vm.itemType = it },
                            )
                        }
                    }
                    OttoCard {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            CardHeading(stringResource(R.string.lot_date_kind))
                            Chips(
                                options = listOf(DateKind.DUE to stringResource(R.string.lot_date_due), DateKind.OCCASION to stringResource(R.string.lot_date_occasion)),
                                selected = vm.dateKind,
                                onSelect = { vm.dateKind = it },
                            )
                            SecondaryButton(
                                vm.date?.let { Dates.day(it) } ?: stringResource(R.string.lot_pick_date),
                                onClick = { pickDate = true },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            if (vm.showErrors && vm.date == null) Text(required, style = OttoType.Note.copy(color = OttoColors.Bad))
                            if (vm.dateKind == DateKind.OCCASION) {
                                FieldLabel(stringResource(R.string.lot_shop))
                                Chips(
                                    options = p.value.filter { it.type == PartyType.SHOP }.map { it.id to it.name },
                                    selected = vm.shopId,
                                    onSelect = { vm.shopId = it },
                                )
                                if (vm.showErrors && vm.shopId == null) Text(required, style = OttoType.Note.copy(color = OttoColors.Bad))
                                Disclosure(stringResource(R.string.why)) {
                                    Text(stringResource(R.string.lot_plan_hint), style = OttoType.Note)
                                }
                            }
                        }
                    }
                    vm.error?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad)) }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            PrimaryButton(stringResource(R.string.lot_create), onClick = { vm.create(onCreated) }, loading = vm.busy)
        }
    }

    if (pickDate) {
        val state = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { pickDate = false },
            confirmButton = {
                TextAction(stringResource(R.string.action_done), {
                    state.selectedDateMillis?.let {
                        vm.date = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()
                    }
                    pickDate = false
                })
            },
            dismissButton = { TextAction(stringResource(R.string.action_cancel), { pickDate = false }) },
        ) { DatePicker(state) }
    }
}
